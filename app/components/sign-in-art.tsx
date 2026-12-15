import { BookOpen, Film, Gamepad2, Tv } from "lucide-react";
import SceneWordmark from "./scene-wordmark";

export default function SignInArt() {
  return (
    <div className="entry-stage">
      <div className="entry-panorama" aria-hidden="true">
        <img width={1774} height={887} src="/branding/scene-cinema.webp" alt="" fetchPriority="high" />
      </div>
      <SceneWordmark />
      <div className="entry-caption">
        <p>Find your next<br /><em>favourite.</em></p>
        <ul>
          <li><Film /> Films</li>
          <li><Tv /> TV series</li>
          <li><Gamepad2 /> Games</li>
          <li><BookOpen /> Manga</li>
        </ul>
      </div>
    </div>
  );
}
