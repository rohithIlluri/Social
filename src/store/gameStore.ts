import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { TagGameState, TagGameInvite, TagGameResult } from '@/types'

interface GameStats {
  totalEncounters: number
  totalInteractions: number
  gamesPlayed: number
  gamesWon: number
  currentStreak: number
  longestStreak: number
  lastActiveDate: string | null
}

// Tag Battle specific stats
interface TagBattleStats {
  tagBattleWins: number
  tagBattleLosses: number
  totalTagsLanded: number
  fastestTag: number | null // milliseconds
}

interface GameState extends GameStats, TagBattleStats {
  // Tag Battle state
  activeTagGame: TagGameState | null
  pendingInvite: TagGameInvite | null

  // Actions
  incrementEncounters: () => void
  incrementInteractions: () => void
  recordGame: (won: boolean) => void
  checkStreak: () => void
  resetStats: () => void

  // Tag Battle actions
  setActiveTagGame: (game: TagGameState | null) => void
  updateTagGameState: (updates: Partial<TagGameState>) => void
  setPendingInvite: (invite: TagGameInvite | null) => void
  recordTagBattleResult: (result: TagGameResult, won: boolean) => void
  recordTagLanded: (reactionTime?: number) => void
}

const initialStats: GameStats = {
  totalEncounters: 0,
  totalInteractions: 0,
  gamesPlayed: 0,
  gamesWon: 0,
  currentStreak: 0,
  longestStreak: 0,
  lastActiveDate: null,
}

const initialTagBattleStats: TagBattleStats = {
  tagBattleWins: 0,
  tagBattleLosses: 0,
  totalTagsLanded: 0,
  fastestTag: null,
}

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      ...initialStats,
      ...initialTagBattleStats,
      activeTagGame: null,
      pendingInvite: null,

      incrementEncounters: () => {
        set((state) => ({ totalEncounters: state.totalEncounters + 1 }))
      },

      incrementInteractions: () => {
        set((state) => ({ totalInteractions: state.totalInteractions + 1 }))
      },

      recordGame: (won) => {
        set((state) => ({
          gamesPlayed: state.gamesPlayed + 1,
          gamesWon: won ? state.gamesWon + 1 : state.gamesWon,
        }))
      },

      checkStreak: () => {
        const { lastActiveDate, currentStreak, longestStreak } = get()
        const today = new Date().toDateString()

        if (lastActiveDate === today) {
          return // Already checked in today
        }

        const yesterday = new Date()
        yesterday.setDate(yesterday.getDate() - 1)
        const yesterdayStr = yesterday.toDateString()

        if (lastActiveDate === yesterdayStr) {
          // Continue streak
          const newStreak = currentStreak + 1
          set({
            currentStreak: newStreak,
            longestStreak: Math.max(newStreak, longestStreak),
            lastActiveDate: today,
          })
        } else if (lastActiveDate !== today) {
          // Reset streak
          set({
            currentStreak: 1,
            lastActiveDate: today,
          })
        }
      },

      resetStats: () => set({ ...initialStats, ...initialTagBattleStats }),

      // ===========================================
      // Tag Battle Actions
      // ===========================================

      setActiveTagGame: (game) => {
        set({ activeTagGame: game })
      },

      updateTagGameState: (updates) => {
        set((state) => ({
          activeTagGame: state.activeTagGame
            ? { ...state.activeTagGame, ...updates }
            : null,
        }))
      },

      setPendingInvite: (invite) => {
        set({ pendingInvite: invite })
      },

      recordTagBattleResult: (_result, won) => {
        set((state) => ({
          gamesPlayed: state.gamesPlayed + 1,
          gamesWon: won ? state.gamesWon + 1 : state.gamesWon,
          tagBattleWins: won ? state.tagBattleWins + 1 : state.tagBattleWins,
          tagBattleLosses: won ? state.tagBattleLosses : state.tagBattleLosses + 1,
          activeTagGame: null,
        }))
      },

      recordTagLanded: (reactionTime) => {
        set((state) => ({
          totalTagsLanded: state.totalTagsLanded + 1,
          fastestTag:
            reactionTime !== undefined
              ? state.fastestTag === null
                ? reactionTime
                : Math.min(state.fastestTag, reactionTime)
              : state.fastestTag,
        }))
      },
    }),
    {
      name: 'friendcatcher-game',
      partialize: (state) => ({
        // Persist stats but not active game state
        totalEncounters: state.totalEncounters,
        totalInteractions: state.totalInteractions,
        gamesPlayed: state.gamesPlayed,
        gamesWon: state.gamesWon,
        currentStreak: state.currentStreak,
        longestStreak: state.longestStreak,
        lastActiveDate: state.lastActiveDate,
        tagBattleWins: state.tagBattleWins,
        tagBattleLosses: state.tagBattleLosses,
        totalTagsLanded: state.totalTagsLanded,
        fastestTag: state.fastestTag,
      }),
    }
  )
)
