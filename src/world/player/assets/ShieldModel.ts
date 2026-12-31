import * as THREE from 'three';

/**
 * Preserved procedural Knight shield model. This asset is intentionally not
 * attached to the player or loaded by gameplay while shield equipment is shelved.
 */
export function createShieldModel() {
  const shield = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-0.2, 0.25);
  shape.lineTo(0.2, 0.25);
  shape.lineTo(0.19, -0.08);
  shape.quadraticCurveTo(0.16, -0.25, 0, -0.34);
  shape.quadraticCurveTo(-0.16, -0.25, -0.19, -0.08);
  shape.closePath();
  const bodyGeometry = new THREE.ExtrudeGeometry(shape, { depth: 0.055, bevelEnabled: true, bevelSegments: 1, steps: 1, bevelSize: 0.012, bevelThickness: 0.012 });
  const body = new THREE.Mesh(bodyGeometry, new THREE.MeshStandardMaterial({ color: '#315b78', roughness: 0.62, metalness: 0.18 }));
  body.castShadow = true;
  body.receiveShadow = true;
  shield.add(body);
  const rimShape = new THREE.Shape();
  rimShape.moveTo(-0.205, 0.255);
  rimShape.lineTo(0.205, 0.255);
  rimShape.lineTo(0.195, -0.08);
  rimShape.quadraticCurveTo(0.16, -0.27, 0, -0.36);
  rimShape.quadraticCurveTo(-0.16, -0.27, -0.195, -0.08);
  rimShape.closePath();
  const rim = new THREE.Mesh(new THREE.ExtrudeGeometry(rimShape, { depth: 0.025, bevelEnabled: false, steps: 1 }), new THREE.MeshStandardMaterial({ color: '#c39a4a', metalness: 0.62, roughness: 0.4 }));
  rim.position.z = -0.012;
  rim.castShadow = true;
  shield.add(rim);
  const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.035, 8), new THREE.MeshStandardMaterial({ color: '#d5dce0', metalness: 0.72, roughness: 0.3 }));
  boss.rotation.x = Math.PI / 2;
  boss.position.set(0, 0.015, 0.075);
  boss.castShadow = true;
  shield.add(boss);
  return shield;
  }

