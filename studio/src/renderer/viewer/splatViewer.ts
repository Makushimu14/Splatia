import { SparkRenderer, SplatMesh } from '@sparkjsdev/spark';
import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { measurePly, type OpenedModel } from '@splatia/core';
import { NO_KEYS, actionForKey, displacement, startPosition, yawOf, type MoveKeys } from './firstPersonMotion';

/** Full-window 3D view of a model, walked through with the mouse and keyboard. */
export class SplatViewer {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(70, 1, 0.05, 1000);
  private readonly controls: PointerLockControls;
  private readonly timer = new THREE.Timer();
  private readonly resize = new ResizeObserver(() => this.fit());
  private readonly direction = new THREE.Vector3();
  private keys: MoveKeys = { ...NO_KEYS };
  private mesh: SplatMesh | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    // Spark recommends no antialiasing: splats are already smooth.
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.setClearColor(0x000000, 1);
    this.scene.add(new SparkRenderer({ renderer: this.renderer }));

    this.controls = new PointerLockControls(this.camera, canvas);
    canvas.addEventListener('click', this.lock);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.releaseKeys);
    this.controls.addEventListener('unlock', this.releaseKeys);
    this.resize.observe(canvas);
    this.fit();
    this.renderer.setAnimationLoop(this.frame);
  }

  /** Shows a model. Resolves once it is ready to be seen. */
  async show(model: OpenedModel): Promise<void> {
    this.clear();
    const mesh = new SplatMesh({ fileBytes: model.bytes.slice(0) });
    // Inria models use the COLMAP axes (Y down, Z forward): turn them upright.
    mesh.quaternion.set(1, 0, 0, 0);
    this.scene.add(mesh);
    this.mesh = mesh;
    await mesh.initialized;
    // Real scenes rarely have anything sensible at the origin: start near their centre.
    const start = startPosition(measurePly(model.bytes));
    this.camera.position.set(start.x, start.y, start.z);
    this.camera.rotation.set(0, 0, 0);
  }

  onLockChange(listener: (locked: boolean) => void): void {
    this.controls.addEventListener('lock', () => listener(true));
    this.controls.addEventListener('unlock', () => listener(false));
  }

  dispose(): void {
    this.clear();
    this.renderer.setAnimationLoop(null);
    this.timer.dispose();
    this.resize.disconnect();
    this.canvas.removeEventListener('click', this.lock);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.releaseKeys);
    this.controls.unlock();
    this.controls.dispose();
    this.renderer.dispose();
  }

  private clear(): void {
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.dispose();
      this.mesh = null;
    }
  }

  private readonly lock = (): void => {
    this.controls.lock();
  };

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    const action = actionForKey(event.code);
    if (action === null || !this.controls.isLocked) return;
    event.preventDefault();
    this.keys = { ...this.keys, [action]: true };
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    const action = actionForKey(event.code);
    if (action !== null) this.keys = { ...this.keys, [action]: false };
  };

  private readonly releaseKeys = (): void => {
    this.keys = { ...NO_KEYS };
  };

  private fit(): void {
    const width = this.canvas.clientWidth || 1;
    const height = this.canvas.clientHeight || 1;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  private readonly frame = (time: DOMHighResTimeStamp): void => {
    this.timer.update(time);
    // Cap the step so a stalled frame does not teleport the camera.
    const seconds = Math.min(this.timer.getDelta(), 0.1);
    this.camera.getWorldDirection(this.direction);
    const move = displacement(this.keys, yawOf(this.direction), seconds);
    this.camera.position.x += move.x;
    this.camera.position.y += move.y;
    this.camera.position.z += move.z;
    this.renderer.render(this.scene, this.camera);
  };
}
