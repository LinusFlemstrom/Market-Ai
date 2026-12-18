import { Camera, SwitchCamera } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { useCamera } from "./use-camera";

interface ViewfinderProps {
  onPhoto: (photo: Blob) => void;
  onClose: () => void;
  onFailure: (message: string) => void;
}

export function Viewfinder({ onPhoto, onClose, onFailure }: ViewfinderProps) {
  const camera = useCamera(onFailure);

  async function take() {
    const photo = await camera.takePhoto();
    if (photo) onPhoto(photo);
    else onFailure("The photo could not be taken. Try again, or upload one.");
  }

  return (
    <>
      <div className="relative aspect-[4/3] bg-ink text-white">
        <video
          ref={camera.video}
          muted
          playsInline
          aria-label="Camera picture"
          className={cn(
            "absolute inset-0 size-full object-cover",
            !camera.ready && "invisible",
            camera.mirrored && "-scale-x-100",
          )}
        />
        {!camera.ready && (
          <p role="status" className="absolute inset-0 flex items-center justify-center">
            Waiting for the camera
          </p>
        )}
      </div>
      <div className="flex flex-wrap gap-3 border-t border-line p-4">
        <Button disabled={!camera.ready} onClick={take}>
          <Camera size={18} aria-hidden />
          Take photo
        </Button>
        {camera.canSwitch && (
          <Button variant="secondary" onClick={camera.switchCamera}>
            <SwitchCamera size={18} aria-hidden />
            Switch camera
          </Button>
        )}
        <Button variant="secondary" onClick={onClose}>
          Close camera
        </Button>
      </div>
    </>
  );
}
