import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export function TermsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg bg-surface border-line">
        <DialogHeader>
          <DialogTitle className="text-ink">ZeitPause — Terms &amp; Conditions</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 text-sm text-ink-2 max-h-[60vh] overflow-y-auto">
          <p><strong>Unofficial vault.</strong> ZeitPause records a server-generated UTC upload start time and a SHA-256 fingerprint of your file. It is a tamper-evident record, not a legally certified timestamp, and offers no guarantee of legal admissibility.</p>
          <p><strong>Size limits.</strong> Photos up to 2 MB, videos up to 20 MB and voice notes up to 10 MB. PDFs over 5 MB show a storage-cost warning but remain uploadable. Uploads are capped at 100 MB total per browser session.</p>
          <p><strong>AI safety scan.</strong> Every upload is checked automatically. Illegal material is refused and removed. Adult or violent content is tagged NSFW and viewers are warned before revealing it.</p>
          <p><strong>Consent first.</strong> Media stays hidden until the viewer chooses to reveal it. Viewers can decline capsules and block senders.</p>
          <p><strong>Deletion.</strong> Deleting removes the media file permanently but keeps an audit tombstone with the original UTC start time and fingerprint.</p>
          <p><strong>Your responsibility.</strong> Only upload content you have the right to share.</p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
