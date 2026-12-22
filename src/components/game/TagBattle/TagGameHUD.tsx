/**
 * Tag Game HUD
 *
 * Displays score dots and round indicator during gameplay.
 */

import { motion } from 'framer-motion'
import { TAG_GAME_ROUNDS_TO_WIN } from '@/utils/constants'

interface TagGameHUDProps {
  myScore: number
  opponentScore: number
  currentRound: number
  myNickname: string
  opponentNickname: string
}

export function TagGameHUD({
  myScore,
  opponentScore,
  currentRound,
  myNickname,
  opponentNickname,
}: TagGameHUDProps) {
  return (
    <div className="absolute top-0 left-0 right-0 p-4 flex items-center justify-between z-10">
      {/* My Score */}
      <div className="flex flex-col items-start gap-1">
        <span className="text-xs text-radar-blip/70 font-medium truncate max-w-[80px]">
          {myNickname}
        </span>
        <div className="flex gap-1.5">
          {Array.from({ length: TAG_GAME_ROUNDS_TO_WIN }).map((_, i) => (
            <motion.div
              key={i}
              className={`w-3 h-3 rounded-full border-2 ${
                i < myScore
                  ? 'bg-radar-blip border-radar-blip'
                  : 'bg-transparent border-radar-blip/30'
              }`}
              initial={false}
              animate={
                i < myScore
                  ? {
                      scale: [1, 1.3, 1],
                      boxShadow: [
                        '0 0 0px rgba(34, 197, 94, 0)',
                        '0 0 12px rgba(34, 197, 94, 0.8)',
                        '0 0 4px rgba(34, 197, 94, 0.4)',
                      ],
                    }
                  : {}
              }
              transition={{ duration: 0.3 }}
            />
          ))}
        </div>
      </div>

      {/* Round Indicator */}
      <motion.div
        className="flex flex-col items-center"
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <span className="text-xs text-white/50 uppercase tracking-wider">Round</span>
        <span className="text-lg font-bold text-white">{currentRound}</span>
      </motion.div>

      {/* Opponent Score */}
      <div className="flex flex-col items-end gap-1">
        <span className="text-xs text-sunrise-500/70 font-medium truncate max-w-[80px]">
          {opponentNickname}
        </span>
        <div className="flex gap-1.5">
          {Array.from({ length: TAG_GAME_ROUNDS_TO_WIN }).map((_, i) => (
            <motion.div
              key={i}
              className={`w-3 h-3 rounded-full border-2 ${
                i < opponentScore
                  ? 'bg-sunrise-500 border-sunrise-500'
                  : 'bg-transparent border-sunrise-500/30'
              }`}
              initial={false}
              animate={
                i < opponentScore
                  ? {
                      scale: [1, 1.3, 1],
                      boxShadow: [
                        '0 0 0px rgba(251, 146, 60, 0)',
                        '0 0 12px rgba(251, 146, 60, 0.8)',
                        '0 0 4px rgba(251, 146, 60, 0.4)',
                      ],
                    }
                  : {}
              }
              transition={{ duration: 0.3 }}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
