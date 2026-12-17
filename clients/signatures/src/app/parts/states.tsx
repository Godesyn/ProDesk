import { LoadError } from '@shared/components/prodesk/states';

/** `what` goes in "Something went wrong loading …". */
export const SmallError = (props: { what: string; onRetry: () => void }) => (
  <LoadError {...props}>Signatures already in people’s emails keep working.</LoadError>
);
