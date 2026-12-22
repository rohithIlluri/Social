/**
 * Tag Game Countdown
 *
 * Full-screen 3-2-1 countdown animation before each round.
 */

import { motion, AnimatePresence } from 'framer-motion'
import { springs } from '@/utils/animations'

interface TagGameCountdownProps {
  count: number | null
}

export function TagGameCountdown({ count }: TagGameCountdownProps) {
  const displayText = count === 0 ? 'GO!' : count

  return (
    <AnimatePresence mode="wait">
      {count !== null && (
        <motion.div
          key="countdown-container"
          className="absolute inset-0 flex items-center justify-center z-30 pointer-events-none"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={count}
              className="relative"
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 1.5, opacity: 0 }}
              transition={springs.snappy}
            >
              {/* Glow ring */}
              <motion.div
                className="absolute inset-0 rounded-full"
                style={{
                  background:
                    count === 0
                      ? 'radial-gradient(circle, rgba(34, 197, 94, 0.4) 0%, transparent 70%)'
                      : 'radial-gradient(circle, rgba(255, 255, 255, 0.2) 0%, transparent 70%)',
                  width: '200px',
                  height: '200px',
                  transform: 'translate(-50%, -50%)',
                  left: '50%',
                  top: '50%',
                }}
                animate={{
                  scale: [1, 1.5, 1],
                  opacity: [0.8, 0, 0.8],
                }}
                transition={{
                  duration: 1,
                  repeat: Infinity,
                }}
              />

              {/* Number/Text */}
              <motion.span
                className={`text-8xl font-black ${
                  count === 0 ? 'text-radar-blip' : 'text-white'
                }`}
                style={{
                  textShadow:
                    count === 0
                      ? '0 0 40px rgba(34, 197, 94, 0.8), 0 0 80px rgba(34, 197, 94, 0.4)'
                      : '0 0 20px rgba(255, 255, 255, 0.5)',
                }}
              >
                {displayText}
              </motion.span>
            </motion.div>
          </AnimatePresence>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
