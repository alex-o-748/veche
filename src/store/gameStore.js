import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import { createInitialGameState } from '../game';
import { multiplayer } from '../services/multiplayer';

/**
 * Game Store
 *
 * Central state management for the game, supporting both local and multiplayer modes.
 *
 * State Structure:
 * - mode: 'local' | 'online' - Current game mode
 * - connected: boolean - WebSocket connection status (online mode)
 * - roomId: string | null - Room code for multiplayer (e.g., "PSKOV-1234")
 * - playerId: number | null - Which player slot this client controls (0, 1, or 2)
 * - room: object | null - Room/lobby state (players, ready status)
 * - gameState: object | null - The actual game state
 * - error: string | null - Error message to display
 */

export const useGameStore = create(
  subscribeWithSelector((set, get) => ({
    // Game mode
    mode: 'local', // 'local' | 'online'

    // Connection state (for multiplayer)
    connected: false,
    roomId: null,
    playerId: null, // 0, 1, or 2 (which faction this client controls)

    // Room/lobby state (for multiplayer)
    room: null,

    // AI players (array of booleans, one per faction: [Nobles, Merchants, Commoners])
    aiPlayers: [false, false, false],

    // Game state
    gameState: null,

    // UI state
    error: null,

    // AI discussion state
    discussionMessages: [], // Array of { playerIndex, faction, message, timestamp }
    discussionLoading: false,

    // ============ Actions ============

    // Connection actions (multiplayer)
    setConnected: (connected) => set({ connected }),
    setRoomId: (roomId) => set({ roomId }),
    setPlayerId: (playerId) => set({ playerId }),
    setRoom: (room) => set({ room }),
    setMode: (mode) => set({ mode }),

    // Game state actions
    // Supports both direct value and functional updates: setGameState(newState) or setGameState(prev => newState)
    setGameState: (gameStateOrUpdater) => set((state) => {
      if (typeof gameStateOrUpdater === 'function') {
        return { gameState: gameStateOrUpdater(state.gameState) };
      }
      return { gameState: gameStateOrUpdater };
    }),

    // Update game state with a partial update
    updateGameState: (updates) => set((state) => ({
      gameState: state.gameState ? { ...state.gameState, ...updates } : null,
    })),

    // Error handling
    setError: (error) => set({ error }),
    clearError: () => set({ error: null }),

    // AI players
    setAiPlayers: (aiPlayers) => set({ aiPlayers }),

    // AI discussion
    setDiscussionLoading: (discussionLoading) => set({ discussionLoading }),
    addDiscussionMessages: (messages) => set((state) => {
      const factions = ['Nobles', 'Merchants', 'Commoners'];
      const newMessages = messages.map((m) => ({
        playerIndex: m.playerIndex,
        faction: factions[m.playerIndex] || 'Unknown',
        message: m.message,
        timestamp: Date.now(),
      }));
      return { discussionMessages: [...state.discussionMessages, ...newMessages] };
    }),
    clearDiscussion: () => set({ discussionMessages: [], discussionLoading: false }),

    // ============ Game Lifecycle ============

    // Initialize a new local game
    // options.ruleset: the rules version to play (RULE_VERSIONS in src/game/state.js); the latest when missing
    initLocalGame: (aiConfig, options = {}) => {
      set({
        mode: 'local',
        gameState: createInitialGameState({ ruleset: options.ruleset }),
        aiPlayers: aiConfig || [false, false, false],
        playerId: null, // In local mode, control all players
        connected: false,
        roomId: null,
        room: null,
        error: null,
        discussionMessages: [],
        discussionLoading: false,
      });
    },

    // Initialize for online multiplayer (called when joining a room)
    initOnlineGame: (roomId, playerId) => {
      set({
        mode: 'online',
        roomId,
        playerId,
        connected: true,
        gameState: null, // Will be set when game starts
        error: null,
      });
    },

    // Reset everything (back to menu/lobby)
    resetStore: () => {
      multiplayer.disconnect();
      set({
        mode: 'local',
        connected: false,
        roomId: null,
        playerId: null,
        room: null,
        gameState: null,
        aiPlayers: [false, false, false],
        error: null,
        discussionMessages: [],
        discussionLoading: false,
      });
    },

    // ============ Online Multiplayer Actions ============

    // Create a new online room. options.ruleset: the rules version its game is played under
    createRoom: async (options = {}) => {
      try {
        set({ error: null });
        const roomId = await multiplayer.createRoom(options);
        set({ roomId });
        return roomId;
      } catch (error) {
        set({ error: error.message });
        throw error;
      }
    },

    // Observe a room (connect to see room state without joining)
    observeRoom: async (roomId) => {
      try {
        set({ error: null, roomId });
        await multiplayer.observeRoom(roomId);
        set({ connected: true });
      } catch (error) {
        set({ error: error.message, roomId: null });
        throw error;
      }
    },

    // Join an existing room
    joinRoom: async (roomId, faction, playerName) => {
      try {
        set({ error: null, roomId });
        await multiplayer.connect(roomId, faction, playerName);
        // The rest is handled by the WebSocket message handlers
      } catch (error) {
        set({ error: error.message, roomId: null });
        throw error;
      }
    },

    // Toggle ready status in lobby
    toggleReady: () => {
      multiplayer.toggleReady();
    },

    // Send a game action (for online mode)
    sendAction: (action) => {
      const { mode } = get();
      if (mode === 'online') {
        multiplayer.sendAction(action);
      }
    },

    // Leave the current room
    leaveRoom: () => {
      multiplayer.leave();
    },

    // ============ Selectors (computed values) ============

    // Get current player (in local mode, returns current turn's player)
    getCurrentPlayer: () => {
      const { gameState, playerId, mode } = get();
      if (!gameState) return null;

      if (mode === 'online' && playerId !== null) {
        return gameState.players[playerId];
      }
      return gameState.players[gameState.currentPlayer];
    },

    // Check if it's this client's turn (for online mode)
    isMyTurn: () => {
      const { gameState, playerId, mode } = get();
      if (!gameState) return false;
      if (mode === 'local') return true; // Local mode always your turn
      return gameState.currentPlayer === playerId;
    },

    // Check if client can vote (hasn't voted yet)
    canVote: () => {
      const { gameState, playerId, mode } = get();
      if (!gameState) return false;
      if (mode === 'local') return true;
      return gameState.eventVotes[playerId] === null;
    },
  }))
);

// Export a helper to access store outside React components
export const getGameStore = () => useGameStore.getState();

// Export subscribe for WebSocket handler to listen to changes
export const subscribeToStore = useGameStore.subscribe;
