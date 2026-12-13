import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  PanResponder,
  Alert,
  Platform,
  StatusBar as RNStatusBar,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Ionicons, Feather } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../../theme/colors';
import { useSocket } from '../../context/SocketContext';
import { useAuth } from '../../context/AuthContext';
import { ConfirmModal } from '../common/ConfirmModal';

const COLOR_PALETTE = [
  '#00F0FF', // Cyan
  '#3B82F6', // Electric Blue
  '#10B981', // Neon Emerald
  '#F59E0B', // Cyber Amber
  '#EF4444', // Flame Red
  '#EC4899', // Hot Pink
  '#8B5CF6', // Ultra Violet
  '#FFFFFF', // Pure White
];

const BRUSH_SIZES = [
  { label: 'Fine', size: 2.5 },
  { label: 'Med', size: 5 },
  { label: 'Bold', size: 9 },
  { label: 'Max', size: 16 },
];

export const DrawApp = ({ visible, onClose }) => {
  const insets = useSafeAreaInsets();
  const { socket } = useSocket();
  const { user, activeRoomCode } = useAuth();

  const topInset = Platform.OS === 'android'
    ? Math.max(insets.top, RNStatusBar.currentHeight || 0) + 10
    : Math.max(insets.top, 20) + 6;

  const bottomInset = Math.max(insets.bottom, 16) + 6;

  // Completed segments from peers and local history
  const [segments, setSegments] = useState([]);
  // Current in-progress local gesture points for instant 120fps preview
  const [currentPoints, setCurrentPoints] = useState([]);

  const [selectedColor, setSelectedColor] = useState('#00F0FF');
  const [selectedSize, setSelectedSize] = useState(5);
  const [tool, setTool] = useState('pen'); // 'pen' | 'eraser'
  const [showClearModal, setShowClearModal] = useState(false);

  const [canvasDim, setCanvasDim] = useState({ width: 360, height: 520 });
  const canvasRef = useRef(null);
  const canvasOffset = useRef({ x: 0, y: 0 });

  const activeStrokeId = useRef(null);
  const currentPointsRef = useRef([]);
  const canvasDimRef = useRef({ width: 360, height: 520 });

  // Update canvas dimension ref
  useEffect(() => {
    canvasDimRef.current = canvasDim;
  }, [canvasDim]);

  // Recalculate canvas absolute position on mount and layout
  const updateCanvasOffset = () => {
    if (canvasRef.current) {
      canvasRef.current.measureInWindow((x, y, w, h) => {
        if (w > 0 && h > 0) {
          canvasOffset.current = { x, y };
          setCanvasDim({ width: w, height: h });
          canvasDimRef.current = { width: w, height: h };
        }
      });
    }
  };

  useEffect(() => {
    if (visible) {
      setTimeout(updateCanvasOffset, 150);
    }
  }, [visible]);

  // Sync with backend socket events
  useEffect(() => {
    if (!socket || !visible) return;

    const handleDrawLine = (data) => {
      setSegments((prev) => [...prev, data]);
    };

    const handleDrawState = (stateLines) => {
      if (Array.isArray(stateLines)) {
        setSegments(stateLines);
      }
    };

    const handleDrawClear = (data) => {
      if (data?.sender) {
        setSegments((prev) => prev.filter((l) => l.sender !== data.sender));
      } else {
        setSegments([]);
      }
    };

    const handleDrawUndo = (data) => {
      if (data?.strokeId) {
        setSegments((prev) => prev.filter((l) => l.strokeId !== data.strokeId));
      } else if (data?.sender) {
        setSegments((prev) => {
          let targetStrokeId = null;
          for (let i = prev.length - 1; i >= 0; i--) {
            if (prev[i].sender === data.sender) {
              targetStrokeId = prev[i].strokeId;
              break;
            }
          }
          if (targetStrokeId) {
            return prev.filter((l) => l.strokeId !== targetStrokeId);
          }
          return prev;
        });
      }
    };

    socket.on('draw_line', handleDrawLine);
    socket.on('draw_state', handleDrawState);
    socket.on('draw_clear', handleDrawClear);
    socket.on('draw_undo', handleDrawUndo);

    socket.emit('get_draw_state', activeRoomCode);

    return () => {
      socket.off('draw_line', handleDrawLine);
      socket.off('draw_state', handleDrawState);
      socket.off('draw_clear', handleDrawClear);
      socket.off('draw_undo', handleDrawUndo);
    };
  }, [socket, visible, activeRoomCode]);

  // Touch gesture responder: uses pageX/pageY - canvasOffset for 100% accurate fingertip tracking
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          const { pageX, pageY } = evt.nativeEvent;
          const currentX = Math.max(0, Math.min(canvasDimRef.current.width, pageX - canvasOffset.current.x));
          const currentY = Math.max(0, Math.min(canvasDimRef.current.height, pageY - canvasOffset.current.y));

          const strokeId = `st_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
          activeStrokeId.current = strokeId;

          const pt = { x: currentX, y: currentY };
          currentPointsRef.current = [pt];
          setCurrentPoints([pt]);
        },
        onPanResponderMove: (evt) => {
          if (!activeStrokeId.current) return;
          const { pageX, pageY } = evt.nativeEvent;
          const currentX = Math.max(0, Math.min(canvasDimRef.current.width, pageX - canvasOffset.current.x));
          const currentY = Math.max(0, Math.min(canvasDimRef.current.height, pageY - canvasOffset.current.y));

          const pts = currentPointsRef.current;
          const lastPt = pts[pts.length - 1];
          if (!lastPt) return;

          const dx = currentX - lastPt.x;
          const dy = currentY - lastPt.y;
          // Filter tiny sub-pixel jitters for smooth performance
          if (dx * dx + dy * dy < 4) return;

          const newPt = { x: currentX, y: currentY };
          pts.push(newPt);
          currentPointsRef.current = pts;
          setCurrentPoints([...pts]);

          // Broadcast normalized line segment to socket peers
          const currentW = canvasDimRef.current.width || 1;
          const currentH = canvasDimRef.current.height || 1;

          const segment = {
            start: { x: lastPt.x / currentW, y: lastPt.y / currentH },
            end: { x: currentX / currentW, y: currentY / currentH },
            color: tool === 'eraser' ? '#0A0C10' : selectedColor,
            size: tool === 'eraser' ? selectedSize * 3.5 : selectedSize,
            tool,
            strokeId: activeStrokeId.current,
            sender: user?.username,
            roomCode: activeRoomCode,
          };

          if (socket && socket.connected) {
            socket.emit('draw_line', segment);
          }
        },
        onPanResponderRelease: () => {
          const pts = currentPointsRef.current;
          if (pts.length > 1 && activeStrokeId.current) {
            const currentW = canvasDimRef.current.width || 1;
            const currentH = canvasDimRef.current.height || 1;
            const newSegments = [];

            for (let i = 0; i < pts.length - 1; i++) {
              newSegments.push({
                start: { x: pts[i].x / currentW, y: pts[i].y / currentH },
                end: { x: pts[i + 1].x / currentW, y: pts[i + 1].y / currentH },
                color: tool === 'eraser' ? '#0A0C10' : selectedColor,
                size: tool === 'eraser' ? selectedSize * 3.5 : selectedSize,
                tool,
                strokeId: activeStrokeId.current,
                sender: user?.username,
                roomCode: activeRoomCode,
              });
            }

            setSegments((prev) => [...prev, ...newSegments]);
          }

          if (socket && socket.connected) {
            socket.emit('draw_end', { roomCode: activeRoomCode });
          }

          activeStrokeId.current = null;
          currentPointsRef.current = [];
          setCurrentPoints([]);
        },
      }),
    [selectedColor, selectedSize, tool, user?.username, activeRoomCode, socket]
  );

  // Group historical segments into continuous smooth SVG paths for ultra-high FPS
  const renderedPaths = useMemo(() => {
    if (!segments || segments.length === 0) return [];
    const strokesMap = new Map();

    segments.forEach((seg) => {
      const id = seg.strokeId || `${seg.sender || 'anon'}_${seg.color}`;
      if (!strokesMap.has(id)) {
        strokesMap.set(id, {
          color: seg.color || '#FF6B00',
          size: seg.size || 5,
          points: [],
        });
      }
      const entry = strokesMap.get(id);
      const w = canvasDim.width || 1;
      const h = canvasDim.height || 1;

      if (entry.points.length === 0 && seg.start) {
        entry.points.push({ x: (seg.start.x || 0) * w, y: (seg.start.y || 0) * h });
      }
      if (seg.end) {
        entry.points.push({ x: (seg.end.x || 0) * w, y: (seg.end.y || 0) * h });
      }
    });

    const paths = [];
    strokesMap.forEach((entry, id) => {
      const pts = entry.points;
      if (pts.length < 2) return;

      let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
      for (let i = 1; i < pts.length; i++) {
        const xc = ((pts[i - 1].x + pts[i].x) / 2).toFixed(1);
        const yc = ((pts[i - 1].y + pts[i].y) / 2).toFixed(1);
        d += ` Q ${pts[i - 1].x.toFixed(1)} ${pts[i - 1].y.toFixed(1)}, ${xc} ${yc}`;
      }
      const last = pts[pts.length - 1];
      d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;

      paths.push({
        id,
        d,
        color: entry.color,
        size: entry.size,
      });
    });

    return paths;
  }, [segments, canvasDim]);

  // Current active stroke path preview
  const activePathD = useMemo(() => {
    if (currentPoints.length < 2) return '';
    let d = `M ${currentPoints[0].x.toFixed(1)} ${currentPoints[0].y.toFixed(1)}`;
    for (let i = 1; i < currentPoints.length; i++) {
      const xc = ((currentPoints[i - 1].x + currentPoints[i].x) / 2).toFixed(1);
      const yc = ((currentPoints[i - 1].y + currentPoints[i].y) / 2).toFixed(1);
      d += ` Q ${currentPoints[i - 1].x.toFixed(1)} ${currentPoints[i - 1].y.toFixed(1)}, ${xc} ${yc}`;
    }
    const last = currentPoints[currentPoints.length - 1];
    d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
    return d;
  }, [currentPoints]);

  const handleClear = () => {
    setShowClearModal(true);
  };

  const handleConfirmClear = () => {
    setSegments((prev) => prev.filter((l) => l.sender !== user?.username));
    socket?.emit('draw_clear', { sender: user?.username, roomCode: activeRoomCode });
    setShowClearModal(false);
  };

  const handleUndo = () => {
    setSegments((prev) => {
      let targetStrokeId = null;
      for (let i = prev.length - 1; i >= 0; i--) {
        if (prev[i].sender === user?.username) {
          targetStrokeId = prev[i].strokeId;
          break;
        }
      }
      if (targetStrokeId) {
        socket?.emit('draw_undo', { strokeId: targetStrokeId, sender: user?.username, roomCode: activeRoomCode });
        return prev.filter((l) => l.strokeId !== targetStrokeId);
      }
      return prev;
    });
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        {/* Modern Cyber Header */}
        <View style={[styles.topBar, { paddingTop: topInset }]}>
          <View style={styles.titleRow}>
            <View style={[styles.iconBadge, { borderColor: 'rgba(192, 132, 252, 0.40)', backgroundColor: 'rgba(192, 132, 252, 0.15)' }]}>
              <Feather name="edit-3" size={17} color="#c084fc" />
            </View>
            <View>
              <Text style={styles.title}>DRAW</Text>
              <View style={styles.liveIndicator}>
                <View style={styles.liveDot} />
                <Text style={styles.liveText}>SYNCED • {activeRoomCode}</Text>
              </View>
            </View>
          </View>

          <View style={styles.topActions}>
            <TouchableOpacity onPress={handleUndo} style={styles.actionGlassBtn}>
              <Ionicons name="arrow-undo-outline" size={18} color="#ededed" />
            </TouchableOpacity>
            <TouchableOpacity onPress={handleClear} style={styles.actionGlassBtn}>
              <Ionicons name="trash-outline" size={18} color="#ef4444" />
            </TouchableOpacity>
            <TouchableOpacity onPress={onClose} style={[styles.actionGlassBtn, styles.closeGlassBtn]}>
              <Ionicons name="close" size={20} color="#ededed" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Drawing Surface */}
        <View
          ref={canvasRef}
          style={styles.canvasContainer}
          onLayout={updateCanvasOffset}
          {...panResponder.panHandlers}
        >
          {/* Subtle Modern Dot Grid */}
          <View style={styles.gridOverlay} pointerEvents="none" />

          <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
            {/* Render completed grouped paths */}
            {renderedPaths.map((p) => (
              <Path
                key={p.id}
                d={p.d}
                stroke={p.color}
                strokeWidth={p.size}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            ))}

            {/* Render active in-progress stroke preview */}
            {activePathD ? (
              <Path
                d={activePathD}
                stroke={tool === 'eraser' ? '#0A0C10' : selectedColor}
                strokeWidth={tool === 'eraser' ? selectedSize * 3.5 : selectedSize}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            ) : null}
          </Svg>
        </View>

        {/* Modern Glassmorphic Studio Dock */}
        <View style={[styles.studioDock, { paddingBottom: bottomInset }]}>
          {/* Tool Row */}
          <View style={styles.dockControls}>
            {/* Pen / Eraser Glass Capsule */}
            <View style={styles.glassPill}>
              <TouchableOpacity
                style={[styles.toolTab, tool === 'pen' && styles.toolTabActive]}
                onPress={() => setTool('pen')}
              >
                <Feather
                  name="edit-2"
                  size={16}
                  color={tool === 'pen' ? COLORS.white : COLORS.textSecondary}
                />
                <Text style={[styles.toolTabText, tool === 'pen' && styles.toolTabTextActive]}>
                  Pen
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.toolTab, tool === 'eraser' && styles.toolTabActive]}
                onPress={() => setTool('eraser')}
              >
                <Feather
                  name="trash"
                  size={16}
                  color={tool === 'eraser' ? COLORS.white : COLORS.textSecondary}
                />
                <Text style={[styles.toolTabText, tool === 'eraser' && styles.toolTabTextActive]}>
                  Eraser
                </Text>
              </TouchableOpacity>
            </View>

            {/* Brush Sizes */}
            <View style={styles.sizesPill}>
              {BRUSH_SIZES.map((b) => {
                const isSelected = selectedSize === b.size;
                return (
                  <TouchableOpacity
                    key={b.size}
                    style={[styles.sizeItem, isSelected && styles.sizeItemActive]}
                    onPress={() => setSelectedSize(b.size)}
                  >
                    <View
                      style={[
                        styles.sizeDot,
                        {
                          width: b.size * 1.5,
                          height: b.size * 1.5,
                          borderRadius: b.size,
                          backgroundColor: isSelected ? COLORS.purple : COLORS.gray400,
                        },
                      ]}
                    />
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Color Palette (When in Pen Mode) */}
          {tool === 'pen' && (
            <View style={styles.colorRow}>
              {COLOR_PALETTE.map((hex) => {
                const isSelected = selectedColor === hex;
                return (
                  <TouchableOpacity
                    key={hex}
                    style={[
                      styles.colorDotWrapper,
                      isSelected && styles.colorDotWrapperActive,
                    ]}
                    onPress={() => setSelectedColor(hex)}
                  >
                    <View style={[styles.colorDot, { backgroundColor: hex }]} />
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </View>

        <ConfirmModal
          visible={showClearModal}
          onClose={() => setShowClearModal(false)}
          onConfirm={handleConfirmClear}
          title="CLEAR CANVAS"
          message="Are you sure you want to clear your drawing strokes from the canvas?"
          confirmText="CLEAR"
          cancelText="CANCEL"
          confirmVariant="red"
          icon="trash-2"
        />
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bgDark,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 52,
    paddingBottom: 14,
    paddingHorizontal: 20,
    backgroundColor: 'rgba(15, 18, 26, 0.85)',
    borderBottomWidth: 1,
    borderColor: COLORS.glassBorder,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(192, 132, 252, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(192, 132, 252, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.cream,
    letterSpacing: 1.2,
  },
  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.purple,
  },
  liveText: {
    fontSize: 10,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  actionGlassBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: COLORS.glassBg,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeGlassBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  canvasContainer: {
    flex: 1,
    backgroundColor: '#0A0C10',
    overflow: 'hidden',
  },
  gridOverlay: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.15,
  },
  studioDock: {
    backgroundColor: 'rgba(15, 18, 26, 0.94)',
    borderTopWidth: 1,
    borderColor: COLORS.glassBorder,
    paddingTop: 12,
    paddingBottom: 28,
    paddingHorizontal: 20,
  },
  dockControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  glassPill: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    padding: 3,
  },
  toolTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 11,
  },
  toolTabActive: {
    backgroundColor: COLORS.purple,
  },
  toolTabText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  toolTabTextActive: {
    color: COLORS.white,
    fontWeight: '700',
  },
  sizesPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.glassBorder,
    padding: 3,
  },
  sizeItem: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sizeItemActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  sizeDot: {},
  colorRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 2,
  },
  colorDotWrapper: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorDotWrapperActive: {
    borderColor: COLORS.purple,
    transform: [{ scale: 1.15 }],
  },
  colorDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
  },
});
