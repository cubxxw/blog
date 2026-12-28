import { WebGLRenderer } from 'three';

// Pass the same context to Three. A disabled GPU is a normal condition on a
// reading device and the room already has a fully navigable DOM desktop.
export function roomRenderer(options) {
  const canvas = document.createElement('canvas');
  const attributes = { ...options, alpha: true };
  const context = canvas.getContext('webgl2', attributes) || canvas.getContext('webgl', attributes);
  if (!context) throw new Error('WebGL unavailable');
  return new WebGLRenderer({ ...options, canvas, context });
}
