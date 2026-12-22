/**
 * FriendCatcher Socket.io Profile Exchange Server
 *
 * Lightweight relay server for peer-to-peer profile exchange.
 * Profiles are NEVER stored - server acts purely as a relay.
 *
 * Security:
 * - Firebase Auth token verification on connection
 * - User ID extracted from verified token (prevents spoofing)
 * - Rate limiting on profile requests
 */

import express from 'express'
import cors from 'cors'
import { createServer } from 'http'
import { Server, Socket } from 'socket.io'
import * as admin from 'firebase-admin'

// Initialize Firebase Admin (uses GOOGLE_APPLICATION_CREDENTIALS or default credentials)
admin.initializeApp({
  credential: admin.credential.applicationDefault(),
})

const app = express()
const httpServer = createServer(app)

// Parse allowed origins from environment
const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',') || [
  'http://localhost:3000',
  'http://localhost:5173',
]

// CORS configuration
app.use(
  cors({
    origin: allowedOrigins,
    methods: ['GET', 'POST'],
  })
)

const io = new Server(httpServer, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST'],
  },
  transports: ['websocket', 'polling'],
  pingInterval: 25000,
  pingTimeout: 20000,
})

// Health check endpoint (required for Cloud Run)
app.get('/health', (_, res) => {
  res.status(200).json({ status: 'ok', timestamp: Date.now() })
})

// Root endpoint
app.get('/', (_, res) => {
  res.json({
    service: 'FriendCatcher Profile Exchange',
    version: '1.0.0',
    status: 'running',
  })
})

// Rate limiting map: userId -> last request timestamp
const profileRequestRateLimit = new Map<string, Map<string, number>>()
const RATE_LIMIT_MS = 5000 // 5 seconds between requests for same target

// ===========================================
// Tag Battle Game Types & State
// ===========================================

interface Position {
  x: number
  y: number
}

interface PlayerState {
  userId: string
  nickname: string
  score: number
  position: Position
  lastTagTime: number | null
  isStunned: boolean
  stunTimeout: NodeJS.Timeout | null
}

interface ServerGameState {
  gameId: string
  player1: PlayerState
  player2: PlayerState
  currentRound: number
  phase: 'countdown' | 'playing' | 'round_end' | 'game_over'
  roundStartTime: number
  lastUpdate: number
}

interface PendingInvite {
  gameId: string
  fromUserId: string
  fromNickname: string
  toUserId: string
  createdAt: number
  expiresAt: number
}

// Tag Battle Constants
const TAG_GAME_INVITE_TIMEOUT = 30000 // 30 seconds
const TAG_GAME_COUNTDOWN_SECONDS = 3
const TAG_GAME_HIT_RADIUS = 0.15 // Normalized distance
const TAG_GAME_STUN_DURATION = 500 // ms
const TAG_GAME_ROUNDS_TO_WIN = 3

// Tag Battle State Maps
const activeGames = new Map<string, ServerGameState>()
const playerGames = new Map<string, string>() // oduserId -> gameId
const pendingInvites = new Map<string, PendingInvite>()

/**
 * Check if profile request is rate limited
 */
function isRateLimited(fromUserId: string, targetUserId: string): boolean {
  const userLimits = profileRequestRateLimit.get(fromUserId)
  if (!userLimits) return false

  const lastRequest = userLimits.get(targetUserId)
  if (!lastRequest) return false

  return Date.now() - lastRequest < RATE_LIMIT_MS
}

/**
 * Record a profile request for rate limiting
 */
function recordRequest(fromUserId: string, targetUserId: string): void {
  let userLimits = profileRequestRateLimit.get(fromUserId)
  if (!userLimits) {
    userLimits = new Map()
    profileRequestRateLimit.set(fromUserId, userLimits)
  }
  userLimits.set(targetUserId, Date.now())
}

// Cleanup old rate limit entries every 5 minutes
setInterval(() => {
  const cutoff = Date.now() - RATE_LIMIT_MS * 2
  profileRequestRateLimit.forEach((userLimits, userId) => {
    userLimits.forEach((timestamp, targetId) => {
      if (timestamp < cutoff) {
        userLimits.delete(targetId)
      }
    })
    if (userLimits.size === 0) {
      profileRequestRateLimit.delete(userId)
    }
  })
}, 5 * 60 * 1000)

// ===========================================
// Tag Battle Cleanup Interval
// ===========================================

// Cleanup expired invites and stale games every 30 seconds
setInterval(() => {
  const now = Date.now()

  // Expire old invites
  pendingInvites.forEach((invite, gameId) => {
    if (now > invite.expiresAt) {
      io.to(invite.fromUserId).emit('tag_game:invite_expired', { gameId })
      pendingInvites.delete(gameId)
      console.log(`[TagGame] Invite expired: ${gameId.substring(0, 8)}...`)
    }
  })

  // Cleanup stale games (no activity for 5 minutes)
  activeGames.forEach((game, gameId) => {
    if (now - game.lastUpdate > 5 * 60 * 1000) {
      // Notify both players
      io.to(game.player1.userId).emit('tag_game:error', { message: 'Game timed out' })
      io.to(game.player2.userId).emit('tag_game:error', { message: 'Game timed out' })
      cleanupGame(gameId, 'timeout')
    }
  })
}, 30000)

// ===========================================
// Tag Battle Helper Functions
// ===========================================

/**
 * Check if a tag attempt hits the target
 */
function checkTagHit(
  attackerPos: Position,
  targetPos: Position,
  targetStunned: boolean
): boolean {
  if (targetStunned) return false

  const distance = Math.sqrt(
    Math.pow(attackerPos.x - targetPos.x, 2) +
      Math.pow(attackerPos.y - targetPos.y, 2)
  )

  return distance <= TAG_GAME_HIT_RADIUS
}

/**
 * Get the opponent's userId in a game
 */
function getOpponentId(game: ServerGameState, myUserId: string): string | null {
  if (game.player1.userId === myUserId) return game.player2.userId
  if (game.player2.userId === myUserId) return game.player1.userId
  return null
}

/**
 * Get player state from game by userId
 */
function getPlayerState(
  game: ServerGameState,
  oduserId: string
): PlayerState | null {
  if (game.player1.userId === oduserId) return game.player1
  if (game.player2.userId === oduserId) return game.player2
  return null
}

/**
 * Get opponent state from game by userId
 */
function getOpponentState(
  game: ServerGameState,
  myUserId: string
): PlayerState | null {
  if (game.player1.userId === myUserId) return game.player2
  if (game.player2.userId === myUserId) return game.player1
  return null
}

/**
 * Create initial player state
 */
function createPlayerState(userId: string, nickname: string): PlayerState {
  return {
    userId,
    nickname,
    score: 0,
    position: { x: 0, y: 0 },
    lastTagTime: null,
    isStunned: false,
    stunTimeout: null,
  }
}

/**
 * Cleanup a game and notify players
 */
function cleanupGame(gameId: string, reason: 'completed' | 'forfeit' | 'timeout' | 'disconnect'): void {
  const game = activeGames.get(gameId)
  if (!game) return

  // Clear any pending stun timeouts
  if (game.player1.stunTimeout) clearTimeout(game.player1.stunTimeout)
  if (game.player2.stunTimeout) clearTimeout(game.player2.stunTimeout)

  // Remove player-to-game mappings
  playerGames.delete(game.player1.userId)
  playerGames.delete(game.player2.userId)

  // Remove game
  activeGames.delete(gameId)

  console.log(`[TagGame] Cleaned up game ${gameId.substring(0, 8)}... (${reason})`)
}

/**
 * Start countdown sequence for a game
 */
function startCountdown(gameId: string): void {
  const game = activeGames.get(gameId)
  if (!game) return

  game.phase = 'countdown'
  let count = TAG_GAME_COUNTDOWN_SECONDS

  const countdownInterval = setInterval(() => {
    const currentGame = activeGames.get(gameId)
    if (!currentGame) {
      clearInterval(countdownInterval)
      return
    }

    // Emit countdown to both players
    io.to(currentGame.player1.userId).emit('tag_game:countdown', { count })
    io.to(currentGame.player2.userId).emit('tag_game:countdown', { count })

    if (count === 0) {
      clearInterval(countdownInterval)
      // Start playing
      currentGame.phase = 'playing'
      currentGame.roundStartTime = Date.now()
      currentGame.lastUpdate = Date.now()
    }

    count--
  }, 1000)
}

/**
 * Firebase Auth middleware - verify token and extract userId
 */
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth.token

    if (!token) {
      return next(new Error('Authentication required'))
    }

    // Verify Firebase ID token
    const decoded = await admin.auth().verifyIdToken(token)

    // Attach verified userId to socket (prevents impersonation)
    socket.data.userId = decoded.uid
    socket.data.email = decoded.email

    next()
  } catch (err) {
    console.error('Auth failed:', err)
    next(new Error('Authentication failed'))
  }
})

/**
 * Connection handler
 */
io.on('connection', (socket: Socket) => {
  const userId = socket.data.userId as string
  console.log(`[Connect] User: ${userId.substring(0, 8)}...`)

  // Join user to their personal room for direct messages
  socket.join(userId)

  /**
   * Join a geohash region room
   */
  socket.on('join_region', ({ geohash }: { geohash: string }) => {
    if (!geohash || typeof geohash !== 'string' || geohash.length > 12) {
      return
    }

    // Leave all existing geohash rooms (user can only be in one region)
    socket.rooms.forEach((room) => {
      if (room !== socket.id && room !== userId && room.startsWith('geo:')) {
        socket.leave(room)
      }
    })

    const roomName = `geo:${geohash}`
    socket.join(roomName)
    console.log(`[Region] ${userId.substring(0, 8)}... joined ${geohash}`)
  })

  /**
   * Leave a geohash region room
   */
  socket.on('leave_region', ({ geohash }: { geohash: string }) => {
    if (!geohash) return
    socket.leave(`geo:${geohash}`)
  })

  /**
   * Handle profile request - relay to target user
   */
  socket.on('profile_request', ({ targetUserId }: { targetUserId: string }) => {
    if (!targetUserId || typeof targetUserId !== 'string') {
      return
    }

    // Rate limiting
    if (isRateLimited(userId, targetUserId)) {
      return
    }
    recordRequest(userId, targetUserId)

    // Relay request to target user with VERIFIED sender ID
    io.to(targetUserId).emit('profile_request', {
      fromUserId: userId, // Server-verified, not client-provided
    })
  })

  /**
   * Handle profile response - relay back to requester
   */
  socket.on(
    'profile_response',
    ({
      targetUserId,
      profile,
    }: {
      targetUserId: string
      profile: {
        nickname: string
        avatarColor: string
        interests?: string[]
        realName?: string
      }
    }) => {
      if (!targetUserId || !profile) {
        return
      }

      // Validate profile shape
      if (
        typeof profile.nickname !== 'string' ||
        typeof profile.avatarColor !== 'string'
      ) {
        return
      }

      // Truncate fields to prevent abuse
      const sanitizedProfile = {
        nickname: profile.nickname.substring(0, 50),
        avatarColor: profile.avatarColor.substring(0, 10),
        interests: Array.isArray(profile.interests)
          ? profile.interests.slice(0, 10).map((i) => String(i).substring(0, 50))
          : undefined,
        realName: profile.realName
          ? String(profile.realName).substring(0, 100)
          : undefined,
      }

      // Relay profile to requester with VERIFIED sender ID
      io.to(targetUserId).emit('profile', {
        fromUserId: userId, // Server-verified, not client-provided
        profile: sanitizedProfile,
      })
    }
  )

  // ===========================================
  // Tag Battle Event Handlers
  // ===========================================

  /**
   * Handle game invitation
   */
  socket.on(
    'tag_game:invite',
    ({
      gameId,
      targetUserId,
      fromNickname,
    }: {
      gameId: string
      targetUserId: string
      fromNickname: string
    }) => {
      // Validate inputs
      if (!gameId || !targetUserId || !fromNickname) {
        socket.emit('tag_game:error', { message: 'Invalid invite data' })
        return
      }

      // Check if inviter is already in a game
      if (playerGames.has(userId)) {
        socket.emit('tag_game:error', { message: 'You are already in a game' })
        return
      }

      // Check if target is already in a game
      if (playerGames.has(targetUserId)) {
        socket.emit('tag_game:error', { message: 'Target player is already in a game' })
        return
      }

      // Check if there's already a pending invite for this target
      for (const [, invite] of pendingInvites) {
        if (
          (invite.fromUserId === userId && invite.toUserId === targetUserId) ||
          (invite.fromUserId === targetUserId && invite.toUserId === userId)
        ) {
          socket.emit('tag_game:error', { message: 'Invite already pending' })
          return
        }
      }

      // Create pending invite
      const invite: PendingInvite = {
        gameId,
        fromUserId: userId,
        fromNickname: fromNickname.substring(0, 50),
        toUserId: targetUserId,
        createdAt: Date.now(),
        expiresAt: Date.now() + TAG_GAME_INVITE_TIMEOUT,
      }

      pendingInvites.set(gameId, invite)

      // Send invite to target user
      io.to(targetUserId).emit('tag_game:invited', {
        gameId,
        fromUserId: userId,
        fromNickname: invite.fromNickname,
        toUserId: targetUserId,
        timestamp: invite.createdAt,
        expiresAt: invite.expiresAt,
      })

      console.log(`[TagGame] Invite sent: ${userId.substring(0, 8)}... -> ${targetUserId.substring(0, 8)}...`)
    }
  )

  /**
   * Handle game acceptance
   */
  socket.on(
    'tag_game:accept',
    ({ gameId, nickname }: { gameId: string; nickname: string }) => {
      const invite = pendingInvites.get(gameId)

      // Validate invite
      if (!invite) {
        socket.emit('tag_game:error', { message: 'Invite not found' })
        return
      }

      if (invite.toUserId !== userId) {
        socket.emit('tag_game:error', { message: 'Invite not for you' })
        return
      }

      if (Date.now() > invite.expiresAt) {
        pendingInvites.delete(gameId)
        socket.emit('tag_game:error', { message: 'Invite expired' })
        return
      }

      // Remove pending invite
      pendingInvites.delete(gameId)

      // Create game state
      const game: ServerGameState = {
        gameId,
        player1: createPlayerState(invite.fromUserId, invite.fromNickname),
        player2: createPlayerState(userId, nickname.substring(0, 50)),
        currentRound: 1,
        phase: 'countdown',
        roundStartTime: 0,
        lastUpdate: Date.now(),
      }

      // Store game
      activeGames.set(gameId, game)
      playerGames.set(invite.fromUserId, gameId)
      playerGames.set(userId, gameId)

      // Build game state for clients
      const clientGameState = {
        gameId,
        phase: 'countdown' as const,
        players: {
          me: game.player1,
          opponent: game.player2,
        },
        currentRound: 1,
        roundStartTime: null,
        winnerId: null,
      }

      // Notify both players
      io.to(invite.fromUserId).emit('tag_game:started', {
        ...clientGameState,
        players: {
          me: { ...game.player1, stunTimeout: undefined },
          opponent: { ...game.player2, stunTimeout: undefined },
        },
      })

      io.to(userId).emit('tag_game:started', {
        ...clientGameState,
        players: {
          me: { ...game.player2, stunTimeout: undefined },
          opponent: { ...game.player1, stunTimeout: undefined },
        },
      })

      console.log(`[TagGame] Game started: ${gameId.substring(0, 8)}...`)

      // Start countdown
      startCountdown(gameId)
    }
  )

  /**
   * Handle game decline
   */
  socket.on('tag_game:decline', ({ gameId }: { gameId: string }) => {
    const invite = pendingInvites.get(gameId)

    if (!invite) return

    // Only the target can decline
    if (invite.toUserId !== userId) return

    pendingInvites.delete(gameId)

    // Notify inviter
    io.to(invite.fromUserId).emit('tag_game:invite_expired', { gameId })

    console.log(`[TagGame] Invite declined: ${gameId.substring(0, 8)}...`)
  })

  /**
   * Handle position updates during gameplay
   */
  socket.on(
    'tag_game:position',
    ({
      gameId,
      position,
      velocity,
    }: {
      gameId: string
      position: Position
      velocity: Position
    }) => {
      const game = activeGames.get(gameId)
      if (!game || game.phase !== 'playing') return

      const player = getPlayerState(game, userId)
      const opponentId = getOpponentId(game, userId)

      if (!player || !opponentId) return

      // Update player position
      player.position = {
        x: Math.max(-1, Math.min(1, position.x)),
        y: Math.max(-1, Math.min(1, position.y)),
      }
      game.lastUpdate = Date.now()

      // Relay to opponent
      io.to(opponentId).emit('tag_game:opponent_position', {
        position: player.position,
        velocity: velocity || { x: 0, y: 0 },
        isStunned: player.isStunned,
      })
    }
  )

  /**
   * Handle tag attempt
   */
  socket.on(
    'tag_game:tag_attempt',
    ({
      gameId,
      targetPosition,
      timestamp,
    }: {
      gameId: string
      targetPosition: Position
      timestamp: number
    }) => {
      const game = activeGames.get(gameId)
      if (!game || game.phase !== 'playing') return

      const attacker = getPlayerState(game, userId)
      const opponent = getOpponentState(game, userId)
      const opponentId = getOpponentId(game, userId)

      if (!attacker || !opponent || !opponentId) return

      // Check if attacker can tag (not stunned)
      if (attacker.isStunned) {
        socket.emit('tag_game:tagged', {
          success: false,
          taggerId: userId,
          taggedId: opponentId,
          newScores: [game.player1.score, game.player2.score] as [number, number],
          roundEnded: false,
          gameEnded: false,
        })
        return
      }

      game.lastUpdate = Date.now()

      // Check hit
      const hit = checkTagHit(targetPosition, opponent.position, opponent.isStunned)

      if (hit) {
        // Successful tag!
        attacker.score++
        attacker.lastTagTime = Date.now()

        // Stun the opponent
        opponent.isStunned = true
        if (opponent.stunTimeout) clearTimeout(opponent.stunTimeout)
        opponent.stunTimeout = setTimeout(() => {
          opponent.isStunned = false
          opponent.stunTimeout = null
        }, TAG_GAME_STUN_DURATION)

        const scores: [number, number] =
          game.player1.userId === userId
            ? [game.player1.score, game.player2.score]
            : [game.player2.score, game.player1.score]

        // Check win condition
        const gameEnded = attacker.score >= TAG_GAME_ROUNDS_TO_WIN
        const roundEnded = gameEnded // For now, round = game

        const result = {
          success: true,
          taggerId: userId,
          taggedId: opponentId,
          newScores: scores,
          roundEnded,
          gameEnded,
          winnerId: gameEnded ? userId : undefined,
        }

        // Notify both players
        io.to(userId).emit('tag_game:tagged', result)
        io.to(opponentId).emit('tag_game:tagged', {
          ...result,
          newScores: [scores[1], scores[0]] as [number, number],
        })

        console.log(`[TagGame] Tag! ${userId.substring(0, 8)}... tagged ${opponentId.substring(0, 8)}... (${attacker.score}-${opponent.score})`)

        // Handle game over
        if (gameEnded) {
          game.phase = 'game_over'

          const gameResult = {
            gameId,
            winnerId: userId,
            loserId: opponentId,
            finalScore: scores,
            roundsPlayed: game.currentRound,
            duration: Date.now() - game.roundStartTime,
            xpEarned: 30, // Winner XP
          }

          io.to(userId).emit('tag_game:game_over', gameResult)
          io.to(opponentId).emit('tag_game:game_over', {
            ...gameResult,
            finalScore: [scores[1], scores[0]] as [number, number],
            xpEarned: 15, // Loser XP
          })

          console.log(`[TagGame] Game over: ${gameId.substring(0, 8)}... Winner: ${userId.substring(0, 8)}...`)

          // Cleanup after short delay
          setTimeout(() => cleanupGame(gameId, 'completed'), 1000)
        }
      } else {
        // Miss
        socket.emit('tag_game:tagged', {
          success: false,
          taggerId: userId,
          taggedId: opponentId,
          newScores:
            game.player1.userId === userId
              ? [game.player1.score, game.player2.score]
              : [game.player2.score, game.player1.score],
          roundEnded: false,
          gameEnded: false,
        })
      }
    }
  )

  /**
   * Handle leaving/forfeiting game
   */
  socket.on('tag_game:leave', ({ gameId }: { gameId: string }) => {
    const game = activeGames.get(gameId)

    // Also check pending invites
    const invite = pendingInvites.get(gameId)
    if (invite && invite.fromUserId === userId) {
      pendingInvites.delete(gameId)
      console.log(`[TagGame] Invite cancelled: ${gameId.substring(0, 8)}...`)
      return
    }

    if (!game) return

    const opponentId = getOpponentId(game, userId)
    if (!opponentId) return

    // Declare opponent as winner (forfeit)
    const gameResult = {
      gameId,
      winnerId: opponentId,
      loserId: userId,
      finalScore: [0, 0] as [number, number],
      roundsPlayed: game.currentRound,
      duration: Date.now() - game.roundStartTime,
      xpEarned: 30,
    }

    io.to(opponentId).emit('tag_game:game_over', gameResult)

    console.log(`[TagGame] Player forfeited: ${userId.substring(0, 8)}... Game: ${gameId.substring(0, 8)}...`)

    cleanupGame(gameId, 'forfeit')
  })

  /**
   * Handle disconnection
   */
  socket.on('disconnect', (reason) => {
    console.log(`[Disconnect] User: ${userId.substring(0, 8)}... (${reason})`)

    // Cleanup rate limit entries for this user
    profileRequestRateLimit.delete(userId)

    // Check if user was in a game
    const gameId = playerGames.get(userId)
    if (gameId) {
      const game = activeGames.get(gameId)
      if (game) {
        const opponentId = getOpponentId(game, userId)
        if (opponentId) {
          // Notify opponent and declare them winner
          io.to(opponentId).emit('tag_game:opponent_left', { gameId })
          io.to(opponentId).emit('tag_game:game_over', {
            gameId,
            winnerId: opponentId,
            loserId: userId,
            finalScore: [0, 0] as [number, number],
            roundsPlayed: game.currentRound,
            duration: Date.now() - game.roundStartTime,
            xpEarned: 30,
          })
        }
        cleanupGame(gameId, 'disconnect')
      }
    }

    // Cleanup any pending invites from this user
    pendingInvites.forEach((invite, inviteGameId) => {
      if (invite.fromUserId === userId) {
        io.to(invite.toUserId).emit('tag_game:invite_expired', { gameId: inviteGameId })
        pendingInvites.delete(inviteGameId)
      } else if (invite.toUserId === userId) {
        io.to(invite.fromUserId).emit('tag_game:invite_expired', { gameId: inviteGameId })
        pendingInvites.delete(inviteGameId)
      }
    })
  })
})

// Start server
const PORT = process.env.PORT || 8080
httpServer.listen(PORT, () => {
  console.log(`Socket.io server running on port ${PORT}`)
  console.log(`Allowed origins: ${allowedOrigins.join(', ')}`)
})
