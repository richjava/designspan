import { canFixApplyFailure, summarizeApplyFailure } from "../../core/apply-failure";
import type { ApplyOptions, ApplyResult } from "../../core/variations/types";
import { Button, Dialog } from "../design-system";

export type ApplyPrompt = Extract<ApplyResult, { status: "overlap" | "other-branch" | "conflict" | "failed" }>;

const titles = {
  overlap: "Include your uncommitted changes?",
  "other-branch": "Which branch should get the design?",
  conflict: "The design couldn't be committed",
  failed: "The design couldn't be committed",
};

function Files({ files }: { files: string[] }) {
  return (
    <ul className="max-h-48 overflow-auto rounded-control bg-surface-hover p-2 font-mono text-caption">
      {files.map((f) => <li key={f}>{f}</li>)}
    </ul>
  );
}

export function ApplyDialog({ prompt, onClose, onApply, onFix }: { prompt: ApplyPrompt | null; onClose: () => void; onApply: (options: ApplyOptions) => Promise<void>; onFix?: (message: string) => Promise<void> }) {
  const failure = prompt?.status === "failed" ? summarizeApplyFailure(prompt.message) : null;
  const showFix = !!(onFix && prompt?.status === "failed" && canFixApplyFailure(prompt.message));
  return (
    <Dialog open={!!prompt} onClose={onClose} title={prompt ? titles[prompt.status] : ""}>
      {prompt?.status === "overlap" && (
        <>
          <p>The design builds on changes you haven't committed in these files. Committing can include those changes in the same commit.</p>
          <Files files={prompt.files} />
          <div className="flex justify-end gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={() => onApply({ includeUncommitted: true })}>Include and commit</Button>
          </div>
        </>
      )}
      {prompt?.status === "other-branch" && (
        <>
          <p>This design started on {prompt.original}, but {prompt.current} is checked out now.</p>
          <div className="flex justify-end gap-2">
            <Button onClick={onClose}>Cancel</Button>
            <Button onClick={() => onApply({ target: "current" })}>Commit to {prompt.current}</Button>
            <Button variant="primary" onClick={() => onApply({ target: "original" })}>Commit to {prompt.original}</Button>
          </div>
        </>
      )}
      {prompt?.status === "conflict" && (
        <>
          <p>{prompt.message}</p>
          <Files files={prompt.files} />
          <div className="flex justify-end"><Button onClick={onClose}>OK</Button></div>
        </>
      )}
      {prompt?.status === "failed" && failure && (
        <>
          {failure.issues.length ? (
            <>
              <p>The project's commit hook reported these errors.</p>
              <ul className="max-h-64 overflow-auto rounded-control bg-surface-hover p-2 font-mono text-caption">
                {failure.issues.map((issue) => (
                  <li key={`${issue.file}:${issue.line}:${issue.rule}:${issue.message}`}>
                    {issue.file}{issue.line ? `:${issue.line}` : ""}{issue.rule ? `  ${issue.rule}` : ""}{"  "}{issue.message}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <pre className="max-h-64 overflow-auto rounded-control bg-surface-hover p-2 font-mono text-caption whitespace-pre-wrap">{failure.text}</pre>
          )}
          <div className="flex justify-end gap-2">
            <Button onClick={onClose}>OK</Button>
            {showFix && <Button variant="primary" onClick={() => onFix!(prompt.message)}>Fix errors</Button>}
          </div>
        </>
      )}
    </Dialog>
  );
}
