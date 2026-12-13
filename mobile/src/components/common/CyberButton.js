import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ActivityIndicator, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { COLORS } from '../../theme/colors';

export const CyberButton = ({
  title,
  onPress,
  variant = 'blue', // 'blue' | 'green' | 'purple' | 'cyan' | 'red' | 'orange' | 'glass' | 'outline'
  loading = false,
  disabled = false,
  icon = null,
  style,
  textStyle,
}) => {
  const handlePress = () => {
    if (disabled || loading) return;
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch {}
    if (onPress) onPress();
  };

  const getVariantStyles = () => {
    switch (variant) {
      case 'blue':
        return {
          container: styles.btnBlue,
          text: styles.textBlueBtn,
          iconColor: '#60a5fa',
        };
      case 'green':
        return {
          container: styles.btnGreen,
          text: styles.textGreenBtn,
          iconColor: '#4ade80',
        };
      case 'purple':
        return {
          container: styles.btnPurple,
          text: styles.textPurpleBtn,
          iconColor: '#c084fc',
        };
      case 'cyan':
        return {
          container: styles.btnCyan,
          text: styles.textCyanBtn,
          iconColor: '#00f0ff',
        };
      case 'red':
        return {
          container: styles.btnRed,
          text: styles.textRedBtn,
          iconColor: '#f87171',
        };
      case 'yellow':
        return {
          container: styles.btnYellow,
          text: styles.textYellowBtn,
          iconColor: '#facc15',
        };
      case 'orange':
        return {
          container: styles.btnOrange,
          text: styles.textOrangeBtn,
          iconColor: '#fb923c',
        };
      case 'outline':
        return {
          container: styles.btnOutline,
          text: styles.textOutlineBtn,
          iconColor: '#9ca3af',
        };
      case 'glass':
      case 'cream':
      default:
        return {
          container: styles.btnGlass,
          text: styles.textGlassBtn,
          iconColor: '#ededed',
        };
    }
  };

  const currentVariant = getVariantStyles();

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={handlePress}
      disabled={disabled || loading}
      style={[
        styles.button,
        currentVariant.container,
        disabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color="#ffffff" size="small" />
      ) : (
        <View style={styles.content}>
          {icon && (
            <View style={styles.iconContainer}>
              {typeof icon === 'string' ? (
                <Ionicons name={icon} size={16} color={currentVariant.iconColor} />
              ) : (
                icon
              )}
            </View>
          )}
          <Text style={[styles.text, currentVariant.text, textStyle]}>
            {title}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

export const GlassButton = CyberButton;

const styles = StyleSheet.create({
  button: {
    height: 48,
    paddingHorizontal: 18,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconContainer: {
    marginRight: 8,
  },
  text: {
    fontSize: 13,
    fontWeight: '700',
    fontFamily: 'monospace',
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  disabled: {
    opacity: 0.35,
  },

  // Cyber Blue
  btnBlue: {
    backgroundColor: 'rgba(59, 130, 246, 0.15)',
    borderColor: '#3b82f6',
  },
  textBlueBtn: {
    color: '#60a5fa',
  },

  // Cyber Green
  btnGreen: {
    backgroundColor: 'rgba(34, 197, 94, 0.15)',
    borderColor: '#22c55e',
  },
  textGreenBtn: {
    color: '#4ade80',
  },

  // Cyber Purple
  btnPurple: {
    backgroundColor: 'rgba(168, 85, 247, 0.15)',
    borderColor: '#a855f7',
  },
  textPurpleBtn: {
    color: '#c084fc',
  },

  // Cyber Cyan
  btnCyan: {
    backgroundColor: 'rgba(0, 240, 255, 0.15)',
    borderColor: '#00f0ff',
  },
  textCyanBtn: {
    color: '#00f0ff',
  },

  // Cyber Red
  btnRed: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderColor: '#ef4444',
  },
  textRedBtn: {
    color: '#f87171',
  },

  // Cyber Yellow
  btnYellow: {
    backgroundColor: 'rgba(234, 179, 8, 0.15)',
    borderWidth: 1,
    borderColor: '#eab308',
  },
  textYellowBtn: {
    color: '#facc15',
    textShadowColor: 'rgba(234, 179, 8, 0.5)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 6,
  },

  // Cyber Orange
  btnOrange: {
    backgroundColor: 'rgba(255, 115, 0, 0.15)',
    borderColor: '#ff7300',
  },
  textOrangeBtn: {
    color: '#fb923c',
  },

  // Cyber Glass
  btnGlass: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  textGlassBtn: {
    color: '#ededed',
  },

  // Cyber Outline
  btnOutline: {
    backgroundColor: 'transparent',
    borderColor: '#374151',
  },
  textOutlineBtn: {
    color: '#9ca3af',
  },
});
