import React from "react";
import { CourseCertificateClient } from "@/components/course/CourseCertificateClient";

export default function CourseCertificatePage({
  params,
}: {
  params: { pathId: string };
}) {
  return <CourseCertificateClient pathId={params.pathId} />;
}
