export default function SceneWordmark({ decorative = false }: { decorative?: boolean }) {
  return (
    <span className="scene-brand-mark scene-flask" aria-hidden={decorative}>
      <img src="/branding/flask.png" alt="" width={38} height={38} draggable={false} />
      scene
    </span>
  );
}
