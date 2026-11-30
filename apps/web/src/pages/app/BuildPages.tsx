import { Camera, Mic } from 'lucide-react';
import type { ReactNode } from 'react';
import { Materials, Payments, Pending, Timeline } from '../../components/track/Panels';
import { NoProject } from '../../components/ui/NoProject';
import { runTrackVoice } from '../../features/trackFlow';
import { compressImage } from '../../lib/image';
import { useApp } from '../../store/app';

function BuildPage({ intro, what, children, photo }: { intro: string; what: string; children: (p: NonNullable<ReturnType<typeof useApp.getState>['project']>) => ReactNode; photo?: boolean }) {
  const project = useApp((s) => s.project);
  const loading = useApp((s) => s.loadingProject);
  if (!project) return loading ? null : <NoProject what={what} />;
  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-5 flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-muted">{intro}</p>
        <div className="flex shrink-0 gap-2">
          {photo && (
            <label className="btn-ghost cursor-pointer"><Camera size={17} /> Upload photo
              <input type="file" accept="image/*" capture="environment" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) runTrackVoice(await compressImage(f)); }} />
            </label>
          )}
          <button className="btn-accent" onClick={() => runTrackVoice()}><Mic size={17} /> Speak an update</button>
        </div>
      </div>
      {children(project)}
    </div>
  );
}

export const TimelinePage = () => <BuildPage what="your construction timeline" intro="Every update you speak — progress, deliveries, payments and photos — in date order." photo>{(p) => <Timeline project={p} />}</BuildPage>;
export const PaymentsPage = () => <BuildPage what="your payments" intro="All money spent on the house, by category and month. Say “paid the mason 12 thousand” to add one.">{(p) => <Payments project={p} />}</BuildPage>;
export const MaterialsPage = () => <BuildPage what="your material log" intro="Cement, steel, sand, bricks and more. Say “20 bags of cement arrived” to log a delivery.">{(p) => <Materials project={p} />}</BuildPage>;
export const TasksPage = () => <BuildPage what="pending work" intro="Construction steps for your house. Say “plastering started” or tap a step to update it.">{(p) => <Pending project={p} />}</BuildPage>;
export const PhotosPage = () => <BuildPage what="site photos" intro="Photo diary of your site. Upload a photo and describe it by voice." photo>{(p) => <Timeline project={p} photosOnly />}</BuildPage>;
