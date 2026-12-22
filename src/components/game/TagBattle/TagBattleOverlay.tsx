/**
 * Tag Battle Overlay
 *
 * Full-screen game overlay that sits on top of the radar.
 * Contains HUD, countdown, opponent blip, and result screen.
 */

import { motion, AnimatePresence } from 'framer-motion'
import { useCallback, useRef } from 'react'
import { useTagBattle } from './TagBattleProvider'
import { TagGameHUD } from './TagGameHUD'
import { TagGameCountdown } from './TagGameCountdown'
import { TagGameResult } from './TagGameResult'
import { TagGameInviteModal } from './TagGameInviteModal'
import { useUserStore } from '@/store/userStore'

export function TagBattleOverlay() {
  const user = useUserStore((s) => s.user)
  const {
    gameState,
    pendingInvite,
    opponentPosition,
    countdownValue,
    acceptInvite,
    declineInvite,
    attemptTag,
    leaveGame,
  } = useTagBattle()

  const containerRef = useRef<HTMLDivElement>(null)

  // Handle tap/click to tag
  const handleTap = useCallback(
    (event: React.MouseEvent | React.TouchEvent) => {
      if (!gameState || gameState.phase !== 'playing') return
      if (gameState.players.me.isStunned) return

      const container = containerRef.current
      if (!container) return

      // Get tap position
      const rect = container.getBoundingClientRect()
      let clientX: number, clientY: number

      if ('touches' in event) {
        clientX = event.touches[0].clientX
        clientY = event.touches[0].clientY
      } else {
        clientX = event.clientX
        clientY = event.clientY
      }

      // Convert to normalized coordinates (-1 to 1)
      const x = ((clientX - rect.left) / rect.width) * 2 - 1
      const y = -(((clientY - rect.top) / rect.height) * 2 - 1) // Invert Y

      attemptTag({ x, y })
    },
    [gameState, attemptTag]
  )

  // Convert normalized position to screen position
  const getScreenPosition = useCallback((pos: { x: number; y: number }) => {
    const container = containerRef.current
    if (!container) return { left: '50%', top: '50%' }

    const x = ((pos.x + 1) / 2) * 100
    const y = ((-pos.y + 1) / 2) * 100

    return {
      left: `${x}%`,
      top: `${y}%`,
    }
  }, [])

  const isPlaying = gameState?.phase === 'playing'
  const isGameOver = gameState?.phase === 'game_over'
  const showOverlay = gameState && ['countdown', 'playing', 'round_end', 'game_over'].includes(gameState.phase)

  return (
    <>
      {/* Invite Modal */}
      <TagGameInviteModal
        invite={pendingInvite}
        onAccept={acceptInvite}
        onDecline={declineInvite}
      />

      {/* Game Overlay */}
      <AnimatePresence>
        {showOverlay && gameState && (
          <motion.div
            ref={containerRef}
            className="absolute inset-0 z-50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleTap}
            onTouchStart={handleTap}
            style={{ touchAction: 'none' }}
          >
            {/* Semi-transparent game area border */}
            <div className="absolute inset-4 border-2 border-radar-blip/20 rounded-2xl pointer-events-none" />

            {/* HUD */}
            <TagGameHUD
              myScore={gameState.players.me.score}
              opponentScore={gameState.players.opponent.score}
              currentRound={gameState.currentRound}
              myNickname={gameState.players.me.nickname}
              opponentNickname={gameState.players.opponent.nickname}
            />

            {/* Countdown */}
            <TagGameCountdown count={countdownValue} />

            {/* Opponent Blip (during gameplay) */}
            <AnimatePresence>
              {isPlaying && !gameState.players.opponent.isStunned && (
                <motion.div
                  className="absolute pointer-events-none"
                  style={getScreenPosition(opponentPosition)}
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0, opacity: 0 }}
                >
                  {/* Target blip */}
                  <motion.div
                    className="relative -translate-x-1/2 -translate-y-1/2"
                    animate={{
                      scale: [1, 1.1, 1],
                    }}
                    transition={{
                      duration: 1,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                  >
                    {/* Outer glow */}
                    <div
                      className="absolute w-16 h-16 rounded-full -translate-x-1/2 -translate-y-1/2"
                      style={{
                        background:
                          'radial-gradient(circle, rgba(251, 146, 60, 0.4) 0%, transparent 70%)',
                        left: '50%',
                        top: '50%',
                      }}
                    />

                    {/* Inner blip */}
                    <div
                      className="w-8 h-8 rounded-full bg-sunrise-500 border-2 border-white/50"
                      style={{
                        boxShadow: '0 0 20px rgba(251, 146, 60, 0.8)',
                      }}
                    />

                    {/* Target reticle */}
                    <svg
                      className="absolute -translate-x-1/2 -translate-y-1/2 w-12 h-12"
                      style={{ left: '50%', top: '50%' }}
                      viewBox="0 0 48 48"
                    >
                      <motion.circle
                        cx="24"
                        cy="24"
                        r="20"
                        fill="none"
                        stroke="rgba(251, 146, 60, 0.6)"
                        strokeWidth="1"
                        strokeDasharray="4 4"
                        animate={{ rotate: 360 }}
                        transition={{ duration: 4, repeat: Infinity, ease: 'linear' }}
                      />
                    </svg>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Stunned indicator for opponent */}
            {isPlaying && gameState.players.opponent.isStunned && (
              <motion.div
                className="absolute inset-0 flex items-center justify-center pointer-events-none"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <motion.span
                  className="text-4xl"
                  animate={{ scale: [1, 1.2, 1], rotate: [0, 10, -10, 0] }}
                  transition={{ duration: 0.5 }}
                >
                  💫
                </motion.span>
              </motion.div>
            )}

            {/* Stunned indicator for me */}
            {isPlaying && gameState.players.me.isStunned && (
              <motion.div
                className="absolute inset-0 bg-red-500/20 pointer-events-none"
                initial={{ opacity: 0 }}
                animate={{ opacity: [0.3, 0, 0.3] }}
                transition={{ duration: 0.3 }}
              />
            )}

            {/* Instruction text */}
            {isPlaying && !countdownValue && (
              <motion.div
                className="absolute bottom-8 left-0 right-0 text-center pointer-events-none"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 }}
              >
                <span className="text-sm text-white/50 uppercase tracking-wider">
                  Tap to Tag!
                </span>
              </motion.div>
            )}

            {/* Game Over Result */}
            <AnimatePresence>
              {isGameOver && (
                <TagGameResult
                  won={gameState.winnerId === user?.id}
                  myScore={gameState.players.me.score}
                  opponentScore={gameState.players.opponent.score}
                  onClose={leaveGame}
                />
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Waiting for opponent overlay */}
      <AnimatePresence>
        {gameState?.phase === 'inviting' && (
          <motion.div
            className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-black/80 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            {/* Pulsing radar animation */}
            <motion.div
              className="w-24 h-24 rounded-full border-2 border-radar-blip/50 flex items-center justify-center mb-6"
              animate={{
                boxShadow: [
                  '0 0 0 0 rgba(34, 197, 94, 0.4)',
                  '0 0 0 30px rgba(34, 197, 94, 0)',
                ],
              }}
              transition={{ duration: 1.5, repeat: Infinity }}
            >
              <span className="text-4xl">🏷️</span>
            </motion.div>

            <p className="text-white/70 mb-2">Waiting for opponent...</p>
            <p className="text-white/40 text-sm mb-6">They have 30 seconds to accept</p>

            <motion.button
              className="text-white/50 text-sm underline"
              onClick={leaveGame}
              whileTap={{ scale: 0.95 }}
            >
              Cancel
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
