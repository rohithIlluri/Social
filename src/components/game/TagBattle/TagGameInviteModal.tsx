/**
 * Tag Game Invite Modal
 *
 * Shows incoming game invitation with accept/decline options.
 */

import { motion, AnimatePresence } from 'framer-motion'
import { useEffect, useState } from 'react'
import { Button } from '@/components/common/Button'
import { backdropVariants, scaleVariants } from '@/utils/animations'
import type { TagGameInvite } from '@/types'

interface TagGameInviteModalProps {
  invite: TagGameInvite | null
  onAccept: () => void
  onDecline: () => void
}

export function TagGameInviteModal({ invite, onAccept, onDecline }: TagGameInviteModalProps) {
  const [timeLeft, setTimeLeft] = useState(30)

  // Countdown timer
  useEffect(() => {
    if (!invite) {
      setTimeLeft(30)
      return
    }

    const remaining = Math.max(0, Math.floor((invite.expiresAt - Date.now()) / 1000))
    setTimeLeft(remaining)

    const interval = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval)
          onDecline()
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => clearInterval(interval)
  }, [invite, onDecline])

  return (
    <AnimatePresence>
      {invite && (
        <motion.div
          className="fixed inset-0 z-60 flex items-center justify-center p-4"
          variants={backdropVariants}
          initial="hidden"
          animate="visible"
          exit="exit"
        >
          {/* Backdrop */}
          <motion.div
            className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            onClick={onDecline}
          />

          {/* Modal Content */}
          <motion.div
            className="relative bg-obsidian-900 border border-radar-blip/20 rounded-2xl p-6 max-w-sm w-full"
            variants={scaleVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
          >
            {/* Glow effect */}
            <div className="absolute inset-0 rounded-2xl bg-gradient-to-b from-radar-blip/10 to-transparent pointer-events-none" />

            {/* Timer ring */}
            <div className="absolute -top-3 -right-3">
              <div className="relative w-12 h-12">
                <svg className="w-12 h-12 transform -rotate-90">
                  <circle
                    cx="24"
                    cy="24"
                    r="20"
                    fill="none"
                    stroke="rgba(34, 197, 94, 0.2)"
                    strokeWidth="4"
                  />
                  <motion.circle
                    cx="24"
                    cy="24"
                    r="20"
                    fill="none"
                    stroke="#22c55e"
                    strokeWidth="4"
                    strokeLinecap="round"
                    initial={{ pathLength: 1 }}
                    animate={{ pathLength: timeLeft / 30 }}
                    transition={{ duration: 1, ease: 'linear' }}
                    style={{
                      strokeDasharray: '126',
                      strokeDashoffset: '0',
                    }}
                  />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center text-sm font-bold text-white">
                  {timeLeft}
                </span>
              </div>
            </div>

            {/* Content */}
            <div className="relative flex flex-col items-center text-center">
              {/* Game icon */}
              <motion.div
                className="w-16 h-16 rounded-full bg-radar-blip/20 flex items-center justify-center mb-4"
                animate={{
                  scale: [1, 1.1, 1],
                  boxShadow: [
                    '0 0 0 0 rgba(34, 197, 94, 0.4)',
                    '0 0 0 20px rgba(34, 197, 94, 0)',
                    '0 0 0 0 rgba(34, 197, 94, 0)',
                  ],
                }}
                transition={{ duration: 2, repeat: Infinity }}
              >
                <span className="text-3xl">🏷️</span>
              </motion.div>

              <h2 className="text-xl font-bold text-white mb-1">Tag Battle!</h2>

              <p className="text-white/60 mb-1">
                <span className="text-radar-blip font-semibold">{invite.fromNickname}</span>
              </p>
              <p className="text-white/40 text-sm mb-6">wants to play with you</p>

              {/* Rules hint */}
              <div className="bg-obsidian-800/50 rounded-lg p-3 mb-6 w-full">
                <p className="text-xs text-white/50">
                  Tap your opponent's blip to tag them. First to 3 tags wins!
                </p>
              </div>

              {/* Buttons */}
              <div className="flex gap-3 w-full">
                <Button variant="ghost" onClick={onDecline} className="flex-1">
                  Decline
                </Button>
                <Button variant="primary" onClick={onAccept} className="flex-1">
                  Accept
                </Button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
