/**
 * Tag Battle Game Service via Socket.io
 *
 * Handles real-time game events between two players.
 * Reuses the same Socket.io connection as profileExchange.
 *
 * Events:
 * - tag_game:invite - Send/receive game invitation
 * - tag_game:accept/decline - Respond to invitation
 * - tag_game:countdown - 3-2-1 countdown sync
 * - tag_game:position - Real-time position updates
 * - tag_game:tag_attempt - Attempt to tag opponent
 * - tag_game:tagged - Successful tag notification
 * - tag_game:game_over - Game result
 */

import { io, Socket } from 'socket.io-client'
import { auth } from './firebase'
import type { TagGameInvite, TagGameState, TagGameResult } from '@/types'

// Position data for real-time updates
export interface PositionUpdate {
  position: { x: number; y: number }
  velocity: { x: number; y: number }
  isStunned: boolean
}

// Tag attempt result
export interface TagResult {
  success: boolean
  taggerId: string
  taggedId: string
  newScores: [number, number]
  roundEnded: boolean
  gameEnded: boolean
  winnerId?: string
}

// Callback types
type InviteCallback = (invite: TagGameInvite) => void
type GameStartCallback = (state: TagGameState) => void
type CountdownCallback = (count: number) => void
type PositionCallback = (data: PositionUpdate) => void
type TagResultCallback = (result: TagResult) => void
type GameOverCallback = (result: TagGameResult) => void
type ErrorCallback = (error: string) => void

class TagGameService {
  private socket: Socket | null = null
  private connectionPromise: Promise<void> | null = null
  private currentGameId: string | null = null

  // Callbacks
  private inviteCallbacks: Set<InviteCallback> = new Set()
  private gameStartCallbacks: Set<GameStartCallback> = new Set()
  private countdownCallbacks: Set<CountdownCallback> = new Set()
  private positionCallbacks: Set<PositionCallback> = new Set()
  private tagResultCallbacks: Set<TagResultCallback> = new Set()
  private gameOverCallbacks: Set<GameOverCallback> = new Set()
  private errorCallbacks: Set<ErrorCallback> = new Set()

  /**
   * Connect to Socket.io server
   */
  async connect(): Promise<void> {
    if (this.connectionPromise) {
      return this.connectionPromise
    }

    if (this.socket?.connected) {
      return Promise.resolve()
    }

    this.connectionPromise = this._connect()
    try {
      await this.connectionPromise
    } finally {
      this.connectionPromise = null
    }
  }

  private async _connect(): Promise<void> {
    const user = auth.currentUser
    if (!user) {
      throw new Error('User not authenticated')
    }

    const token = await user.getIdToken()
    const serverUrl = import.meta.env.VITE_SOCKET_SERVER_URL

    if (!serverUrl) {
      console.warn('[TagGame] Socket server URL not set')
      return
    }

    this.socket = io(serverUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
      timeout: 10000,
    })

    this.setupEventHandlers()

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Connection timeout'))
      }, 15000)

      this.socket!.on('connect', () => {
        clearTimeout(timeout)
        console.log('[TagGame] Connected')
        resolve()
      })

      this.socket!.on('connect_error', (err) => {
        clearTimeout(timeout)
        console.error('[TagGame] Connection error:', err.message)
        reject(err)
      })
    })
  }

  /**
   * Set up event handlers for tag game events
   */
  private setupEventHandlers(): void {
    if (!this.socket) return

    // Incoming game invitation
    this.socket.on('tag_game:invited', (invite: TagGameInvite) => {
      console.log('[TagGame] Received invitation from', invite.fromNickname)
      this.inviteCallbacks.forEach((cb) => cb(invite))
    })

    // Invitation expired
    this.socket.on('tag_game:invite_expired', ({ gameId }: { gameId: string }) => {
      console.log('[TagGame] Invitation expired:', gameId)
      this.errorCallbacks.forEach((cb) => cb('Invitation expired'))
    })

    // Game started (after acceptance)
    this.socket.on('tag_game:started', (state: TagGameState) => {
      console.log('[TagGame] Game started:', state.gameId)
      this.currentGameId = state.gameId
      this.gameStartCallbacks.forEach((cb) => cb(state))
    })

    // Countdown tick
    this.socket.on('tag_game:countdown', ({ count }: { count: number }) => {
      this.countdownCallbacks.forEach((cb) => cb(count))
    })

    // Opponent position update
    this.socket.on('tag_game:opponent_position', (data: PositionUpdate) => {
      this.positionCallbacks.forEach((cb) => cb(data))
    })

    // Tag result (hit or miss)
    this.socket.on('tag_game:tagged', (result: TagResult) => {
      console.log('[TagGame] Tag result:', result)
      this.tagResultCallbacks.forEach((cb) => cb(result))
    })

    // Game over
    this.socket.on('tag_game:game_over', (result: TagGameResult) => {
      console.log('[TagGame] Game over:', result)
      this.currentGameId = null
      this.gameOverCallbacks.forEach((cb) => cb(result))
    })

    // Opponent left/disconnected
    this.socket.on('tag_game:opponent_left', () => {
      console.log('[TagGame] Opponent left')
      this.currentGameId = null
      this.errorCallbacks.forEach((cb) => cb('Opponent disconnected'))
    })

    // Error
    this.socket.on('tag_game:error', ({ message }: { message: string }) => {
      console.error('[TagGame] Error:', message)
      this.errorCallbacks.forEach((cb) => cb(message))
    })

    // Reconnection handling
    this.socket.on('reconnect', () => {
      console.log('[TagGame] Reconnected')
      // If was in a game, notify about potential desync
      if (this.currentGameId) {
        this.errorCallbacks.forEach((cb) => cb('Connection lost during game'))
        this.currentGameId = null
      }
    })
  }

  // ===========================================
  // Game Actions
  // ===========================================

  /**
   * Send game invitation to another user
   */
  sendInvite(targetUserId: string, myNickname: string): string {
    if (!this.socket?.connected) {
      throw new Error('Not connected')
    }

    const gameId = `tag_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`

    this.socket.emit('tag_game:invite', {
      gameId,
      targetUserId,
      fromNickname: myNickname,
    })

    this.currentGameId = gameId
    return gameId
  }

  /**
   * Accept a game invitation
   */
  acceptInvite(gameId: string, myNickname: string): void {
    if (!this.socket?.connected) {
      throw new Error('Not connected')
    }

    this.socket.emit('tag_game:accept', { gameId, nickname: myNickname })
    this.currentGameId = gameId
  }

  /**
   * Decline a game invitation
   */
  declineInvite(gameId: string): void {
    if (!this.socket?.connected) return
    this.socket.emit('tag_game:decline', { gameId })
  }

  /**
   * Signal ready for next round
   */
  signalReady(): void {
    if (!this.socket?.connected || !this.currentGameId) return
    this.socket.emit('tag_game:ready', { gameId: this.currentGameId })
  }

  /**
   * Send position update (call at ~30fps during gameplay)
   */
  updatePosition(position: { x: number; y: number }, velocity: { x: number; y: number }): void {
    if (!this.socket?.connected || !this.currentGameId) return

    this.socket.emit('tag_game:position', {
      gameId: this.currentGameId,
      position,
      velocity,
    })
  }

  /**
   * Attempt to tag opponent at position
   */
  attemptTag(targetPosition: { x: number; y: number }): void {
    if (!this.socket?.connected || !this.currentGameId) return

    this.socket.emit('tag_game:tag_attempt', {
      gameId: this.currentGameId,
      targetPosition,
      timestamp: Date.now(),
    })
  }

  /**
   * Leave/forfeit current game
   */
  leaveGame(): void {
    if (!this.socket?.connected || !this.currentGameId) return

    this.socket.emit('tag_game:leave', { gameId: this.currentGameId })
    this.currentGameId = null
  }

  // ===========================================
  // Event Subscriptions
  // ===========================================

  onInvite(callback: InviteCallback): () => void {
    this.inviteCallbacks.add(callback)
    return () => this.inviteCallbacks.delete(callback)
  }

  onGameStart(callback: GameStartCallback): () => void {
    this.gameStartCallbacks.add(callback)
    return () => this.gameStartCallbacks.delete(callback)
  }

  onCountdown(callback: CountdownCallback): () => void {
    this.countdownCallbacks.add(callback)
    return () => this.countdownCallbacks.delete(callback)
  }

  onOpponentPosition(callback: PositionCallback): () => void {
    this.positionCallbacks.add(callback)
    return () => this.positionCallbacks.delete(callback)
  }

  onTagResult(callback: TagResultCallback): () => void {
    this.tagResultCallbacks.add(callback)
    return () => this.tagResultCallbacks.delete(callback)
  }

  onGameOver(callback: GameOverCallback): () => void {
    this.gameOverCallbacks.add(callback)
    return () => this.gameOverCallbacks.delete(callback)
  }

  onError(callback: ErrorCallback): () => void {
    this.errorCallbacks.add(callback)
    return () => this.errorCallbacks.delete(callback)
  }

  // ===========================================
  // Utilities
  // ===========================================

  isConnected(): boolean {
    return this.socket?.connected ?? false
  }

  isInGame(): boolean {
    return this.currentGameId !== null
  }

  getCurrentGameId(): string | null {
    return this.currentGameId
  }

  disconnect(): void {
    if (this.currentGameId) {
      this.leaveGame()
    }
    if (this.socket) {
      this.socket.disconnect()
      this.socket = null
    }
    this.clearCallbacks()
  }

  private clearCallbacks(): void {
    this.inviteCallbacks.clear()
    this.gameStartCallbacks.clear()
    this.countdownCallbacks.clear()
    this.positionCallbacks.clear()
    this.tagResultCallbacks.clear()
    this.gameOverCallbacks.clear()
    this.errorCallbacks.clear()
  }
}

// Singleton instance
export const tagGameService = new TagGameService()
