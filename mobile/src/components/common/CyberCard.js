import React from 'react';
import { View, StyleSheet } from 'react-native';
import { COLORS } from '../../theme/colors';

export const CyberCard = ({
  children,
  style,
  borderColor = COLORS.borderGray,
  accent = null,
}) => {
  return (
    <View style={[styles.card, { borderColor }, style]}>
      {accent && (
        <View
          style={[
            styles.accentBar,
            {
              backgroundColor:
                accent === 'blue'
                  ? COLORS.blue
                  : accent === 'green'
                  ? COLORS.green
                  : accent === 'purple'
                  ? COLORS.purple
                  : accent === 'cyan'
                  ? COLORS.cyan
                  : accent === 'yellow'
                  ? COLORS.yellow
                  : accent === 'red'
                  ? COLORS.red
                  : COLORS.borderGray,
            },
          ]}
        />
      )}
      {children}
    </View>
  );
};

export const GlassCard = CyberCard;

const styles = StyleSheet.create({
  card: {
    backgroundColor: 'rgba(20, 20, 25, 0.65)',
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    overflow: 'hidden',
    position: 'relative',
  },
  accentBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2,
  },
});
