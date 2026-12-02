import styles from "./image-row.module.css";

import type { ComponentProps } from "react";

export function ImageRow({ caption, children, ...props }: ComponentProps<"figure"> & { caption?: string }) {
  return (
    <figure data-image-row {...props}>
      <div className={styles.images} data-content-default-styles="off">
        {children}
      </div>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}
