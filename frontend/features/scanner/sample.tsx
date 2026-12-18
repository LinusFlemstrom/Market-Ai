import { BadgeCheck, LoaderCircle, Play } from "lucide-react";
import Image from "next/image";
import styles from "./scanner.module.css";

export const SAMPLE_IMAGE = "/air-max-90.webp";

export function Sample({ onTry, loading }: { onTry: () => void; loading: boolean }) {
  return (
    <div className={styles.sample}>
      <div className={styles.frame} aria-hidden>
        <span /><span /><span /><span />
      </div>
      <Image
        src={SAMPLE_IMAGE}
        width={1536}
        height={1024}
        alt="A blue and white Nike Air Max 90 sneaker"
        preload
        unoptimized
        draggable={false}
        className={styles.shoe}
      />
      <div className={styles.laser} aria-hidden />
      <div className={styles.label}>
        <BadgeCheck aria-hidden size={21} fill="var(--color-brand)" color="white" />
        Nike Air Max 90
      </div>
      <button type="button" className={styles.try} disabled={loading} onClick={onTry}>
        <span className="grid size-8 place-items-center rounded-full bg-brand text-white">
          {loading ? <LoaderCircle size={16} className="animate-spin" aria-hidden /> : <Play aria-hidden size={14} fill="currentColor" />}
        </span>
        Try sample scan
      </button>
    </div>
  );
}
