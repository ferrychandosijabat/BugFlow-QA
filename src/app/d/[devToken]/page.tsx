'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { ProjectTrackerView } from '@/components/ProjectTrackerView';

export default function DeveloperTrackerPage() {
  const params = useParams<{ devToken: string }>();
  const devToken = typeof params?.devToken === 'string' ? params.devToken : '';
  return <ProjectTrackerView mode="dev" token={devToken} />;
}
