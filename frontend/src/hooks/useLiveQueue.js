import { useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';
import { queueApi } from '../services/api';
import { getTodayIST } from '../utils/dateUtils';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';

export const useLiveQueue = (dateStr, session = 'morning') => {
  const targetDate = dateStr || getTodayIST();
  const targetSession = session === 'evening' ? 'evening' : 'morning';
  const [queue, setQueue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [connectionMode, setConnectionMode] = useState('connecting');
  const socketRef = useRef(null);
  const pollTimerRef = useRef(null);

  const fetchSnapshot = useCallback(async () => {
    try {
      const res =
        targetDate === getTodayIST()
          ? await queueApi.getLive(targetSession)
          : await queueApi.getByDate(targetDate, targetSession);
      setQueue(res.data);
      setError('');
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to load live queue.');
    } finally {
      setLoading(false);
    }
  }, [targetDate, targetSession]);

  useEffect(() => {
    setLoading(true);
    fetchSnapshot();

    const startPolling = () => {
      if (pollTimerRef.current) return;
      setConnectionMode('polling');
      pollTimerRef.current = setInterval(fetchSnapshot, 10000);
    };

    const stopPolling = () => {
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };

    const socket = io(SOCKET_URL, {
      query: { date: targetDate, session: targetSession },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 2000,
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setConnectionMode('realtime');
      stopPolling();
      socket.emit('queue:subscribe', { date: targetDate, session: targetSession });
    });

    socket.on('queue:updated', (snapshot) => {
      if (
        snapshot &&
        snapshot.date === targetDate &&
        snapshot.session === targetSession
      ) {
        setQueue(snapshot);
        setLoading(false);
        setError('');
      }
    });

    socket.on('disconnect', () => {
      startPolling();
    });

    socket.on('connect_error', () => {
      startPolling();
    });

    return () => {
      stopPolling();
      socket.disconnect();
    };
  }, [targetDate, targetSession, fetchSnapshot]);

  return {
    queue,
    loading,
    error,
    connectionMode,
    refresh: fetchSnapshot,
  };
};
