import { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Float, Lightformer } from '@react-three/drei';
import * as THREE from 'three';
import { useAppStore } from '../state/useAppStore';

/**
 * Hero 3D scene (lazy chunk — the app is fully usable before this loads):
 *  - glossy maroon/pink metallic progress ring (weekly sessions), slow idle
 *    rotation, parallax tilt from touch drag / granted device motion
 *  - floating low-poly dumbbell + plate cluster with pink rim lighting
 *  - instanced particle burst + ring shockwave on PR
 *
 * One <Canvas> for the whole app. dpr capped [1,2]; frameloop drops to
 * "demand" when the document is hidden so nothing renders off-screen.
 * R3F disposes geometries/materials on unmount.
 */

const MAROON = new THREE.Color('#5C0A1E');
const MAROON_DARK = new THREE.Color('#3D0714');
const PINK = new THREE.Color('#FF2D78');

function ProgressRing({ progress }: { progress: number }): JSX.Element {
  const group = useRef<THREE.Group>(null);
  const arc = useRef<THREE.Mesh>(null);

  // rebuild the arc geometry only when progress changes (≈ once a day),
  // never per frame
  useEffect(() => {
    if (!arc.current) return;
    const theta = Math.max(0.02, progress * Math.PI * 2);
    const old = arc.current.geometry;
    arc.current.geometry = new THREE.TorusGeometry(1.18, 0.135, 24, 96, theta);
    arc.current.rotation.z = Math.PI / 2 - theta / 2; // arc grows from 12 o'clock
    old.dispose();
    return () => {
      arc.current?.geometry.dispose();
    };
  }, [progress]);

  useFrame((_, delta) => {
    if (group.current) group.current.rotation.z += delta * 0.12; // slow idle spin
  });

  return (
    <group ref={group}>
      {/* base track: dark maroon metal */}
      <mesh>
        <torusGeometry args={[1.18, 0.14, 24, 96]} />
        <meshStandardMaterial color={MAROON_DARK} metalness={0.85} roughness={0.32} envMapIntensity={0.9} />
      </mesh>
      {/* progress arc: hot pink */}
      <mesh ref={arc}>
        <torusGeometry args={[1.18, 0.135, 24, 96, Math.max(0.02, progress * Math.PI * 2)]} />
        <meshStandardMaterial
          color={PINK}
          emissive={PINK}
          emissiveIntensity={0.55}
          metalness={0.4}
          roughness={0.22}
          envMapIntensity={1.4}
        />
      </mesh>
    </group>
  );
}

/** Low-poly dumbbell drifting behind the ring. */
function Dumbbell(): JSX.Element {
  return (
    <Float speed={1.1} rotationIntensity={0.5} floatIntensity={1.1}>
      <group position={[-2.5, 0.6, -1.6]} rotation={[0.5, 0.4, 0.9]} scale={0.62}>
        {/* handle */}
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.09, 0.09, 1.5, 12]} />
          <meshStandardMaterial color={MAROON} metalness={0.9} roughness={0.25} envMapIntensity={1.1} />
        </mesh>
        {/* plates */}
        {[-0.62, 0.62].map((x) => (
          <group key={x} position={[x, 0, 0]}>
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.42, 0.42, 0.14, 8]} />
              <meshStandardMaterial color={MAROON} metalness={0.85} roughness={0.3} envMapIntensity={0.9} />
            </mesh>
            <mesh rotation={[0, 0, Math.PI / 2]} position={[x > 0 ? 0.14 : -0.14, 0, 0]}>
              <cylinderGeometry args={[0.26, 0.26, 0.1, 8]} />
              <meshStandardMaterial color={PINK} emissive={PINK} emissiveIntensity={0.35} metalness={0.5} roughness={0.3} />
            </mesh>
          </group>
        ))}
      </group>
    </Float>
  );
}

/** Plate cluster (instanced) drifting on the other side. */
function PlateCluster(): JSX.Element {
  const mesh = useRef<THREE.InstancedMesh>(null);
  const count = 4;
  const seeds = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        pos: new THREE.Vector3(2.4 + (i % 2) * 0.7, -0.8 + (i - 1.5) * 0.5, -2.2 - (i % 3) * 0.4),
        rot: new THREE.Euler(i * 1.1, i * 0.7, i * 0.4),
        scale: 0.5 + (i % 3) * 0.12,
      })),
    [],
  );

  useEffect(() => {
    if (!mesh.current) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    seeds.forEach((s, i) => {
      q.setFromEuler(s.rot);
      m.compose(s.pos, q, new THREE.Vector3(s.scale, s.scale, s.scale));
      mesh.current?.setMatrixAt(i, m);
    });
    mesh.current.instanceMatrix.needsUpdate = true;
    return () => {
      mesh.current?.dispose();
    };
  }, [seeds]);

  return (
    <Float speed={0.9} rotationIntensity={0.3} floatIntensity={0.8}>
      <instancedMesh ref={mesh} args={[undefined, undefined, count]}>
        <cylinderGeometry args={[0.5, 0.5, 0.16, 10]} />
        <meshStandardMaterial color={MAROON} metalness={0.8} roughness={0.35} envMapIntensity={0.8} />
      </instancedMesh>
    </Float>
  );
}

/** PR celebration: instanced particle burst + expanding ring shockwave. */
function PRBurst(): JSX.Element | null {
  const prBurst = useAppStore((s) => s.prBurst);
  const particles = useRef<THREE.InstancedMesh>(null);
  const shock = useRef<THREE.Mesh>(null);
  const anim = useRef<{ start: number } | null>(null);
  const count = 90;

  const dirs = useMemo(() => {
    const list: THREE.Vector3[] = [];
    for (let i = 0; i < count; i++) {
      const v = new THREE.Vector3().randomDirection();
      v.z *= 0.6; // flatten toward the screen plane
      list.push(v);
    }
    return list;
  }, []);

  useEffect(() => {
    if (prBurst > 0) anim.current = { start: performance.now() };
  }, [prBurst]);

  useFrame(() => {
    const a = anim.current;
    if (!a) return;
    const t = (performance.now() - a.start) / 900; // 0..1 over 0.9s
    if (t >= 1) {
      anim.current = null;
      if (particles.current) particles.current.visible = false;
      if (shock.current) shock.current.visible = false;
      return;
    }
    const ease = 1 - Math.pow(1 - t, 3);
    if (particles.current) {
      particles.current.visible = true;
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const scale = 0.05 * (1 - t * 0.8);
      dirs.forEach((d, i) => {
        const dist = 0.3 + ease * 2.6;
        m.compose(d.clone().multiplyScalar(dist), q, new THREE.Vector3(scale, scale, scale));
        particles.current?.setMatrixAt(i, m);
      });
      particles.current.instanceMatrix.needsUpdate = true;
    }
    if (shock.current) {
      shock.current.visible = true;
      const s = 0.4 + ease * 3.4;
      shock.current.scale.setScalar(s);
      (shock.current.material as THREE.MeshBasicMaterial).opacity = 0.85 * (1 - t);
    }
  });

  return (
    <group>
      <instancedMesh ref={particles} args={[undefined, undefined, count]} visible={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshBasicMaterial color={PINK} transparent opacity={0.95} />
      </instancedMesh>
      <mesh ref={shock} visible={false}>
        <ringGeometry args={[0.95, 1.02, 64]} />
        <meshBasicMaterial color={PINK} transparent side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/** Damped parallax: the whole scene leans toward the tilt target. */
function Parallax({ children }: { children: React.ReactNode }): JSX.Element {
  const group = useRef<THREE.Group>(null);
  const tilt = useAppStore((s) => s.tilt);
  const smooth = useRef({ x: 0, y: 0 });

  useFrame((_, delta) => {
    if (!group.current) return;
    const k = Math.min(1, delta * 6);
    smooth.current.x += (tilt.x * 0.5 - smooth.current.x) * k;
    smooth.current.y += (tilt.y * 0.35 - smooth.current.y) * k;
    group.current.rotation.x = smooth.current.y;
    group.current.rotation.y = smooth.current.x;
  });

  return <group ref={group}>{children}</group>;
}

function Scene({ progress }: { progress: number }): JSX.Element {
  return (
    <>
      <ambientLight intensity={0.35} />
      <directionalLight position={[3, 4, 3]} intensity={1.6} color="#fff4f8" />
      <pointLight position={[-4, 1.5, -2]} intensity={9} color="#FF2D78" distance={12} />
      <pointLight position={[0, -3, 2]} intensity={4} color="#8A1230" distance={9} />
      {/* tiny baked environment — local cubemap, no HDRI fetch */}
      <Environment resolution={64} frames={1}>
        <Lightformer intensity={2.2} position={[0, 4, 2]} scale={[8, 2, 1]} color="#ffd7e6" />
        <Lightformer intensity={1.4} position={[-4, 0, -3]} scale={[3, 3, 1]} color="#ff5ca0" />
        <Lightformer intensity={0.8} position={[4, -2, 1]} scale={[4, 1, 1]} color="#8a1230" />
      </Environment>

      <Parallax>
        <ProgressRing progress={progress} />
        <Dumbbell />
        <PlateCluster />
        <PRBurst />
      </Parallax>
    </>
  );
}

export default function Hero3D({ progress }: { progress: number }): JSX.Element {
  const [frameloop, setFrameloop] = useState<'always' | 'demand'>('always');
  useEffect(() => {
    const onVis = (): void => setFrameloop(document.visibilityState === 'visible' ? 'always' : 'demand');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  return (
    <Canvas
      dpr={[1, 2]}
      frameloop={frameloop}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      camera={{ position: [0, 0, 5.4], fov: 44 }}
      onCreated={({ gl }): void => {
        gl.setClearColor(0x000000, 0);
      }}
    >
      <Scene progress={progress} />
    </Canvas>
  );
}
