"use client";

import React, { useEffect, useState } from "react";
import {
  getStudyUrl,
  getWorkspaceUrl,
  MAIN_WORKSPACE_ORIGIN,
  STUDY_PRODUCT_ORIGIN,
} from "@/lib/workspace/host";

export function CrossOriginLink({
  product,
  path = "/",
  className,
  children,
}: {
  product: "study" | "main";
  path?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  const defaultHref =
    product === "study"
      ? `${STUDY_PRODUCT_ORIGIN}${normalized}`
      : `${MAIN_WORKSPACE_ORIGIN}${normalized}`;

  const [href, setHref] = useState<string>(defaultHref);

  useEffect(() => {
    const host = window.location.host;
    setHref(
      product === "study"
        ? getStudyUrl(normalized, host)
        : getWorkspaceUrl(normalized, host)
    );
  }, [product, normalized]);

  return (
    <a href={href} className={className}>
      {children}
    </a>
  );
}
