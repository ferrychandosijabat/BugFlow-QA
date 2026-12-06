'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { ProjectTrackerView } from '@/components/ProjectTrackerView';

export default function ProjectTrackerPage() {
  const params = useParams<{ token: string }>();
  const token = typeof params?.token === 'string' ? params.token : '';
  return <ProjectTrackerView mode="qa" token={token} />;
}
