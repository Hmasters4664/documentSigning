import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  PanResponder,
  GestureResponderEvent,
  PanResponderGestureState,
} from 'react-native';

interface SignaturePlacementProps {
  pageWidth: number;
  pageHeight: number;
  onPositionChange: (x: number, y: number) => void;
  initialX?: number;
  initialY?: number;
  signatureWidth?: number;
  signatureHeight?: number;
}

export const SignaturePlacement: React.FC<SignaturePlacementProps> = ({
  pageWidth,
  pageHeight,
  onPositionChange,
  initialX = 100,
  initialY = 100,
  signatureWidth = 200,
  signatureHeight = 50,
}) => {
  const [position, setPosition] = useState({ x: initialX, y: initialY });
  const positionRef = useRef({ x: initialX, y: initialY });

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: () => {
        // Store current position when touch starts
      },
      onPanResponderMove: (
        _event: GestureResponderEvent,
        gestureState: PanResponderGestureState
      ) => {
        const newX = Math.max(
          0,
          Math.min(
            pageWidth - signatureWidth,
            positionRef.current.x + gestureState.dx
          )
        );
        const newY = Math.max(
          0,
          Math.min(
            pageHeight - signatureHeight,
            positionRef.current.y + gestureState.dy
          )
        );
        setPosition({ x: newX, y: newY });
      },
      onPanResponderRelease: (
        _event: GestureResponderEvent,
        gestureState: PanResponderGestureState
      ) => {
        const newX = Math.max(
          0,
          Math.min(
            pageWidth - signatureWidth,
            positionRef.current.x + gestureState.dx
          )
        );
        const newY = Math.max(
          0,
          Math.min(
            pageHeight - signatureHeight,
            positionRef.current.y + gestureState.dy
          )
        );
        positionRef.current = { x: newX, y: newY };
        setPosition({ x: newX, y: newY });
        onPositionChange(newX, newY);
      },
    })
  ).current;

  return (
    <View
      style={[
        styles.signaturePlaceholder,
        {
          left: position.x,
          top: position.y,
          width: signatureWidth,
          height: signatureHeight,
        },
      ]}
      {...panResponder.panHandlers}
    >
      <View style={styles.dashedBorder}>
        <Text style={styles.placeholderText}>Signature Here</Text>
        <Text style={styles.dragText}>Drag to position</Text>
      </View>
      <View style={styles.cornerTopLeft} />
      <View style={styles.cornerTopRight} />
      <View style={styles.cornerBottomLeft} />
      <View style={styles.cornerBottomRight} />
    </View>
  );
};

const styles = StyleSheet.create({
  signaturePlaceholder: {
    position: 'absolute',
    backgroundColor: 'rgba(79, 70, 229, 0.1)',
    borderWidth: 2,
    borderColor: '#4F46E5',
    borderStyle: 'dashed',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dashedBorder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  placeholderText: {
    color: '#4F46E5',
    fontSize: 14,
    fontWeight: '600',
  },
  dragText: {
    color: '#6B7280',
    fontSize: 10,
    marginTop: 4,
  },
  cornerTopLeft: {
    position: 'absolute',
    top: -4,
    left: -4,
    width: 12,
    height: 12,
    backgroundColor: '#4F46E5',
    borderRadius: 6,
  },
  cornerTopRight: {
    position: 'absolute',
    top: -4,
    right: -4,
    width: 12,
    height: 12,
    backgroundColor: '#4F46E5',
    borderRadius: 6,
  },
  cornerBottomLeft: {
    position: 'absolute',
    bottom: -4,
    left: -4,
    width: 12,
    height: 12,
    backgroundColor: '#4F46E5',
    borderRadius: 6,
  },
  cornerBottomRight: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    width: 12,
    height: 12,
    backgroundColor: '#4F46E5',
    borderRadius: 6,
  },
});
