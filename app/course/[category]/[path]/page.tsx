import React from "react";
import { CoursePathClient } from "@/components/course/CoursePathClient";

export default function CoursePathPage({
  params,
}: {
  params: { category: string; path: string };
}) {
  return <CoursePathClient categorySlug={params.category} pathSlug={params.path} />;
}
