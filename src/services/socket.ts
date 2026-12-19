/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { io, Socket } from 'socket.io-client';
import type { MatchState, UserAccount } from '../shared/types.ts';

class SocketService {
  public socket: Socket | null = null;
  private reconnectToken: string = '';

  public connect(user: UserAccount): Socket {
    if (this.socket && this.socket.connected) {
      return this.socket;
    }

    const savedToken = localStorage.getItem('cba_reconnect_token') || '';

    this.socket = io(window.location.origin, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });

    this.socket.on('connect', () => {
      this.socket?.emit('session:init', {
        userId: user.id,
        username: user.username,
        avatar: user.avatar,
        reconnectToken: savedToken,
      });
    });

    this.socket.on('session:ready', (data: { reconnectToken: string }) => {
      this.reconnectToken = data.reconnectToken;
      localStorage.setItem('cba_reconnect_token', data.reconnectToken);
    });

    return this.socket;
  }

  public disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }
}

export const socketService = new SocketService();
