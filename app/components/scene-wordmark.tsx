export default function SceneWordmark({ decorative = false }: { decorative?: boolean }) {
  return (
    <span className="scene-brand-mark scene-acid">
      <img
        src="/branding/scene-acid.svg"
        alt={decorative ? "" : "Scene"}
        width={1232}
        height={238}
        draggable={false}
      />
    </span>
  );
}
