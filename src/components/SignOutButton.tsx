
'use client';

import { useState } from 'react';
import { signOut } from 'next-auth/react';

export default function SignOutButton() {
  const [loading, setLoading] = useState(false);

  async function handleSignOut() {
    setLoading(true);

    try {
      await signOut({ redirect: false });
      window.location.replace(`${window.location.origin}/login`);
    } catch (error) {
      console.error('Sign out failed:', error);
      setLoading(false);
    }
  }

  return (
    <button
      type="button"
      className="signout-button"
      onClick={handleSignOut}
      disabled={loading}
    >
      {loading ? 'Signing out...' : 'Sign out'}
    </button>
  );
}
