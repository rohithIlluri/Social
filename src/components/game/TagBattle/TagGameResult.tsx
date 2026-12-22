/**
 * Tag Game Result
 *
 * Victory/defeat screen shown at end of game.
 */

import { motion } from 'framer-motion'
import { Button } from '@/components/common/Button'
import { springs } from '@/utils/animations'
import { XP_TAG_GAME_WIN, XP_TAG_GAME_LOSS } from '@/utils/constants'

interface TagGameResultProps {
  won: boolean
  myScore: number
  opponentScore: number
  onClose: () => void
  onPlayAgain?: () => void
}

export function TagGameResult({
  won,
  myScore,
  opponentScore,
  onClose,
  onPlayAgain,
}: TagGameResultProps) {
  const xpEarned = won ? XP_TAG_GAME_WIN : XP_TAG_GAME_LOSS

  return (
    <motion.div
      className="absolute inset-0 flex flex-col items-center justify-center z-40 bg-black/90 backdrop-blur-md"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      {/* Result text */}
      <motion.div
        className="flex flex-col items-center mb-8"
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={springs.bouncy}
      >
        {/* Icon */}
        <motion.div
          className={`text-7xl mb-4 ${won ? '' : 'grayscale opacity-60'}`}
          animate={
            won
              ? {
                  rotate: [0, -10, 10, -10, 0],
                  scale: [1, 1.1, 1],
                }
              : {}
          }
          transition={{ duration: 0.5, delay: 0.3 }}
        >
          {won ? '🏆' : '😔'}
        </motion.div>

        {/* Title */}
        <motion.h1
          className={`text-4xl font-black ${
            won ? 'text-radar-blip' : 'text-white/60'
          }`}
          style={{
            textShadow: won
              ? '0 0 40px rgba(34, 197, 94, 0.6)'
              : 'none',
          }}
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.2 }}
        >
          {won ? 'VICTORY!' : 'DEFEAT'}
        </motion.h1>

        {/* Score */}
        <motion.div
          className="flex items-center gap-4 mt-4"
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.3 }}
        >
          <span className="text-3xl font-bold text-radar-blip">{myScore}</span>
          <span className="text-xl text-white/40">-</span>
          <span className="text-3xl font-bold text-sunrise-500">{opponentScore}</span>
        </motion.div>
      </motion.div>

      {/* XP Earned */}
      <motion.div
        className="bg-obsidian-800/50 rounded-xl px-6 py-4 mb-8"
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.4 }}
      >
        <div className="flex items-center gap-3">
          <motion.span
            className="text-2xl"
            animate={{ rotate: [0, 360] }}
            transition={{ duration: 1, delay: 0.5 }}
          >
            ✨
          </motion.span>
          <div>
            <p className="text-sm text-white/50">XP Earned</p>
            <motion.p
              className="text-xl font-bold text-radar-blip"
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ delay: 0.6, ...springs.bouncy }}
            >
              +{xpEarned}
            </motion.p>
          </div>
        </div>
      </motion.div>

      {/* Buttons */}
      <motion.div
        className="flex gap-3"
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.5 }}
      >
        <Button variant="ghost" onClick={onClose}>
          Close
        </Button>
        {onPlayAgain && (
          <Button variant="primary" onClick={onPlayAgain}>
            Play Again
          </Button>
        )}
      </motion.div>

      {/* Confetti effect for win */}
      {won && (
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          {Array.from({ length: 20 }).map((_, i) => (
            <motion.div
              key={i}
              className="absolute w-2 h-2 rounded-full"
              style={{
                left: `${Math.random() * 100}%`,
                backgroundColor: ['#22c55e', '#facc15', '#3b82f6', '#ec4899'][
                  Math.floor(Math.random() * 4)
                ],
              }}
              initial={{ y: -20, opacity: 1 }}
              animate={{
                y: window.innerHeight + 20,
                x: (Math.random() - 0.5) * 200,
                rotate: Math.random() * 720,
                opacity: 0,
              }}
              transition={{
                duration: 2 + Math.random() * 2,
                delay: Math.random() * 0.5,
                ease: 'easeOut',
              }}
            />
          ))}
        </div>
      )}
    </motion.div>
  )
}
