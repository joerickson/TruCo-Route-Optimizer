'use client';
import { useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { login } from './actions';

export function LoginForm() {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    // On /login the destination is in ?next=; anywhere else it is the page
    // the visitor was trying to reach.
    const { pathname, search } = window.location;
    const next =
      pathname === '/login' ? new URLSearchParams(search).get('next') ?? '/' : pathname + search;
    formData.set('next', next);
    setError(null);
    startTransition(async () => {
      const result = await login(formData);
      if (result && !result.ok) setError(result.error);
    });
  }

  return (
    <div className="mx-auto mt-24 w-full max-w-sm rounded-lg border bg-card p-6 shadow-sm">
      <h1 className="text-lg font-semibold tracking-tight">
        TruCo<span className="text-primary"> Routes</span>
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">Enter the team password to continue.</p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <Input id="password" name="password" type="password" autoComplete="current-password" autoFocus required />
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </div>
  );
}
