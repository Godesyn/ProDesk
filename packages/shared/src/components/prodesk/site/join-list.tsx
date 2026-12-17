import { useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTRPC } from '../../../lib/trpc';
import { getErrorMessage } from '../../../lib/errors';
import type { RouterInputs } from '@server/trpc/router';
import { cn } from '../../../lib/utils';

type ListInput = RouterInputs['marketing']['joinList'];

/**
 * One email field and a button. Used for "Notify me" and the footer's
 * "Subscribe"; on success the form is replaced by the thank-you line.
 */
export function JoinListForm({
  list,
  app,
  button,
  thanks,
  tone,
}: {
  list: ListInput['list'];
  app?: ListInput['app'];
  button: string;
  thanks: string;
  tone: 'light' | 'dark';
}) {
  const trpc = useTRPC();
  const join = useMutation(trpc.marketing.joinList.mutationOptions());
  const [email, setEmail] = useState('');
  const dark = tone === 'dark';

  function submit(e: FormEvent) {
    e.preventDefault();
    join.mutate({ email, list, app });
  }

  if (join.isSuccess) {
    return (
      <p
        role="status"
        className={cn('flex h-12 items-center text-[15px] font-medium', dark ? 'text-white' : 'text-[#0a0a0a]')}
      >
        {thanks}
      </p>
    );
  }

  return (
    <form onSubmit={submit}>
      <div className="flex gap-2">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="hello@business.com"
          aria-label="Email address"
          autoComplete="email"
          className={cn(
            'h-12 min-w-0 flex-1 rounded-[8px] border px-4 text-[15px] outline-none transition-colors',
            dark
              ? 'border-white/10 bg-[#15181a] text-white placeholder:text-[#7c8282] focus:border-white/50 max-md:border-white/40'
              : 'border-[#ebeded] bg-white text-[#0a0a0a] placeholder:text-[#9aa0a0] focus:border-[#0a0a0a]',
          )}
        />
        <button
          type="submit"
          disabled={join.isPending}
          className={cn(
            'h-12 shrink-0 rounded-[6px] px-[18px] text-[15px] font-medium transition-opacity hover:opacity-85 disabled:opacity-50',
            dark ? 'bg-white text-[#0a0a0a]' : 'bg-[#0a0a0a] text-white',
          )}
        >
          {join.isPending ? 'Sending…' : button}
        </button>
      </div>
      {join.isError && (
        <p role="alert" className={cn('mt-2 text-[13px]', dark ? 'text-[#ff9d94]' : 'text-[#d92d20]')}>
          {getErrorMessage(join.error, 'That didn’t go through. Please try again.')}
        </p>
      )}
    </form>
  );
}
