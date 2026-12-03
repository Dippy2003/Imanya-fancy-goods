import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { authApi } from '../../services/endpoints';

interface ChangePasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const EMPTY = { current_password: '', new_password: '', confirm_password: '' };

/** Lets a signed-in staff member change their own password. */
export const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({ isOpen, onClose }) => {
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  const close = () => {
    setForm(EMPTY);
    setError('');
    setDone(false);
    onClose();
  };

  const update = (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (form.new_password.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (form.new_password !== form.confirm_password) {
      setError('New password and confirmation do not match.');
      return;
    }
    setSaving(true);
    try {
      await authApi.changeOwnPassword(form);
      setForm(EMPTY);
      setDone(true);
    } catch (err: any) {
      setError(err.response?.data?.error?.message || 'Could not change the password. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  // Rendered into <body> so the header's stacking context cannot put it under the sidebar.
  return createPortal(
    <Modal isOpen={isOpen} onClose={close} title="Change password" maxWidth="sm">
      {done ? (
        <div className="space-y-4">
          <p className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
            Your password has been changed. Use the new password next time you sign in.
          </p>
          <Button type="button" className="w-full" onClick={close}>
            Done
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Input
            label="Current password"
            name="current_password"
            type="password"
            autoComplete="current-password"
            value={form.current_password}
            onChange={update}
            required
          />
          <Input
            label="New password"
            name="new_password"
            type="password"
            autoComplete="new-password"
            helperText="At least 8 characters."
            value={form.new_password}
            onChange={update}
            required
          />
          <Input
            label="Confirm new password"
            name="confirm_password"
            type="password"
            autoComplete="new-password"
            value={form.confirm_password}
            onChange={update}
            required
          />
          {error && <p className="text-sm text-rose-600 font-medium">{error}</p>}
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="flex-1" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" className="flex-1" isLoading={saving}>
              Change password
            </Button>
          </div>
        </form>
      )}
    </Modal>,
    document.body,
  );
};
