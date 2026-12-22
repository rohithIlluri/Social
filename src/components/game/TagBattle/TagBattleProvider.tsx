/**
 * Tag Battle Provider
 *
 * Manages game state and Socket.io events for the Tag Battle mini-game.
 * Provides context for all child components to access game state.
 */

import { createContext, useContext, useEffect, useCallback, useRef, useState, ReactNode } from 'react'
import { tagGameService } from '@/services/tagGameService'
import { useGameStore } from '@/store/gameStore'
import { useUserStore } from '@/store/userStore'
import { haptics } from '@/utils/haptics'
import {
  XP_TAG_GAME_WIN,
  XP_TAG_GAME_LOSS,
  XP_TAG_GAME_TAG,
  TAG_GAME_STUN_DURATION,
} from '@/utils/constants'
import type { TagGameState, TagGameInvite } from '@/types'

interface TagBattleContextValue {
  // State
  gameState: TagGameState | null
  pendingInvite: TagGameInvite | null
  opponentPosition: { x: number; y: number }
  countdownValue: number | null
  isConnected: boolean

  // Actions
  sendInvite: (targetUserId: string) => void
  acceptInvite: () => void
  declineInvite: () => void
  attemptTag: (position: { x: number; y: number }) => void
  leaveGame: () => void
}

const TagBattleContext = createContext<TagBattleContextValue | null>(null)

export function useTagBattle() {
  const context = useContext(TagBattleContext)
  if (!context) {
    throw new Error('useTagBattle must be used within TagBattleProvider')
  }
  return context
}

interface TagBattleProviderProps {
  children: ReactNode
}

export function TagBattleProvider({ children }: TagBattleProviderProps) {
  const user = useUserStore((s) => s.user)
  const {
    activeTagGame,
    pendingInvite,
    setActiveTagGame,
    updateTagGameState,
    setPendingInvite,
    recordTagBattleResult,
    recordTagLanded,
  } = useGameStore()
  const addXP = useUserStore((s) => s.addXP)

  const [opponentPosition, setOpponentPosition] = useState({ x: 0, y: 0 })
  const [countdownValue, setCountdownValue] = useState<number | null>(null)
  const [isConnected, setIsConnected] = useState(false)

  // Track round start time for reaction time calculation
  const roundStartTimeRef = useRef<number | null>(null)

  // Connect to Socket.io on mount
  useEffect(() => {
    const connect = async () => {
      try {
        await tagGameService.connect()
        setIsConnected(true)
      } catch (err) {
        console.error('[TagBattle] Failed to connect:', err)
      }
    }

    connect()

    return () => {
      tagGameService.disconnect()
    }
  }, [])

  // Set up event listeners
  useEffect(() => {
    if (!isConnected) return

    // Handle incoming invites
    const unsubInvite = tagGameService.onInvite((invite) => {
      haptics.notification()
      setPendingInvite(invite)
    })

    // Handle game start
    const unsubGameStart = tagGameService.onGameStart((state) => {
      setActiveTagGame(state)
      setPendingInvite(null)
    })

    // Handle countdown
    const unsubCountdown = tagGameService.onCountdown((count) => {
      setCountdownValue(count)
      haptics.gameCountdown()

      if (count === 0) {
        // Round starting
        roundStartTimeRef.current = Date.now()
        setTimeout(() => setCountdownValue(null), 500)
      }
    })

    // Handle opponent position updates
    const unsubPosition = tagGameService.onOpponentPosition((data) => {
      setOpponentPosition(data.position)
    })

    // Handle tag results
    const unsubTagResult = tagGameService.onTagResult((result) => {
      if (result.success) {
        const iAmTagger = result.taggerId === user?.id

        if (iAmTagger) {
          // I landed a tag!
          haptics.tagHit()
          const reactionTime = roundStartTimeRef.current
            ? Date.now() - roundStartTimeRef.current
            : undefined
          recordTagLanded(reactionTime)
          addXP(XP_TAG_GAME_TAG)
        } else {
          // I got tagged
          haptics.gotTagged()
        }

        // Update scores in game state
        if (activeTagGame) {
          updateTagGameState({
            players: {
              ...activeTagGame.players,
              me: {
                ...activeTagGame.players.me,
                score: iAmTagger ? result.newScores[0] : result.newScores[1],
                isStunned: !iAmTagger,
              },
              opponent: {
                ...activeTagGame.players.opponent,
                score: iAmTagger ? result.newScores[1] : result.newScores[0],
                isStunned: iAmTagger,
              },
            },
            phase: result.roundEnded ? 'round_end' : 'playing',
          })

          // Clear stun after duration
          setTimeout(() => {
            updateTagGameState({
              players: {
                ...activeTagGame.players,
                me: { ...activeTagGame.players.me, isStunned: false },
                opponent: { ...activeTagGame.players.opponent, isStunned: false },
              },
            })
          }, TAG_GAME_STUN_DURATION)
        }
      } else {
        // Miss
        haptics.tagMiss()
      }
    })

    // Handle game over
    const unsubGameOver = tagGameService.onGameOver((result) => {
      const won = result.winnerId === user?.id

      if (won) {
        haptics.gameWin()
        addXP(XP_TAG_GAME_WIN)
      } else {
        haptics.gameLose()
        addXP(XP_TAG_GAME_LOSS)
      }

      recordTagBattleResult(result, won)

      // Keep game state briefly to show result
      updateTagGameState({
        phase: 'game_over',
        winnerId: result.winnerId,
      })
    })

    // Handle errors
    const unsubError = tagGameService.onError((error) => {
      console.error('[TagBattle] Error:', error)
      // Clear game state on error
      setActiveTagGame(null)
      setPendingInvite(null)
    })

    return () => {
      unsubInvite()
      unsubGameStart()
      unsubCountdown()
      unsubPosition()
      unsubTagResult()
      unsubGameOver()
      unsubError()
    }
  }, [isConnected, user?.id, activeTagGame, addXP, recordTagBattleResult, recordTagLanded, setActiveTagGame, setPendingInvite, updateTagGameState])

  // Actions
  const sendInvite = useCallback(
    (targetUserId: string) => {
      if (!user) return

      try {
        const gameId = tagGameService.sendInvite(targetUserId, user.nickname)

        // Set initial game state (waiting for acceptance)
        setActiveTagGame({
          gameId,
          phase: 'inviting',
          players: {
            me: {
              userId: user.id,
              nickname: user.nickname,
              score: 0,
              position: { x: 0, y: 0 },
              velocity: { x: 0, y: 0 },
              lastTagTime: null,
              isStunned: false,
            },
            opponent: {
              userId: targetUserId,
              nickname: 'Opponent',
              score: 0,
              position: { x: 0, y: 0 },
              velocity: { x: 0, y: 0 },
              lastTagTime: null,
              isStunned: false,
            },
          },
          currentRound: 1,
          roundStartTime: null,
          winnerId: null,
        })
      } catch (err) {
        console.error('[TagBattle] Failed to send invite:', err)
      }
    },
    [user, setActiveTagGame]
  )

  const acceptInvite = useCallback(() => {
    if (!pendingInvite || !user) return

    tagGameService.acceptInvite(pendingInvite.gameId, user.nickname)
  }, [pendingInvite, user])

  const declineInvite = useCallback(() => {
    if (!pendingInvite) return

    tagGameService.declineInvite(pendingInvite.gameId)
    setPendingInvite(null)
  }, [pendingInvite, setPendingInvite])

  const attemptTag = useCallback((position: { x: number; y: number }) => {
    haptics.tagAttempt()
    tagGameService.attemptTag(position)
  }, [])

  const leaveGame = useCallback(() => {
    tagGameService.leaveGame()
    setActiveTagGame(null)
  }, [setActiveTagGame])

  const value: TagBattleContextValue = {
    gameState: activeTagGame,
    pendingInvite,
    opponentPosition,
    countdownValue,
    isConnected,
    sendInvite,
    acceptInvite,
    declineInvite,
    attemptTag,
    leaveGame,
  }

  return <TagBattleContext.Provider value={value}>{children}</TagBattleContext.Provider>
}
