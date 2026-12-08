import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Accessibility,
  Bell,
  Check,
  ChevronRight,
  Eye,
  EyeOff,
  Globe2,
  HelpCircle,
  LockKeyhole,
  Monitor,
  Moon,
  Palette,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  User,
  Camera,
  Mail,
  LogOut,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { useTheme, ThemePreference, InterfaceDensity, InterfaceFontSize } from './ThemeContext';
import { authApi, customerApi } from '../../services/endpoints';
import { Customer, OTPChallenge } from '../../types';
import { Avatar } from '../../components/ui/Avatar';

type SettingsSection =
  | 'general'
  | 'account'
  | 'appearance'
  | 'notifications'
  | 'security'
  | 'region'
  | 'accessibility'
  | 'help';

const sections: Array<{ id: SettingsSection; label: string; description: string; icon: React.ElementType }> = [
  { id: 'general', label: 'Overview', description: 'General account information', icon: SlidersHorizontal },
  { id: 'account', label: 'Account', description: 'Profile, email and photo', icon: User },
  { id: 'appearance', label: 'Appearance', description: 'Theme and interface density', icon: Palette },
  { id: 'notifications', label: 'Notifications', description: 'Communication preferences', icon: Bell },
  { id: 'security', label: 'Security & Privacy', description: 'Password and privacy controls', icon: LockKeyhole },
  { id: 'region', label: 'Language & Region', description: 'Locale display preferences', icon: Globe2 },
  { id: 'accessibility', label: 'Accessibility', description: 'Contrast, motion and scaling', icon: Accessibility },
  { id: 'help', label: 'Help & About', description: 'Support and application details', icon: HelpCircle },
];

const readPreference = (key: string, fallback: boolean) => {
  try {
    const value = localStorage.getItem(key);
    return value === null ? fallback : value === 'true';
  } catch {
    return fallback;
  }
};

const readTextPreference = (key: string, fallback: string) => {
  try {
    return localStorage.getItem(key) || fallback;
  } catch {
    return fallback;
  }
};

export const SettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const params = useParams<{ section?: string }>();
  const { user, customerProfile, syncCustomerSession, logout } = useAuth();
  const {
    theme,
    setTheme,
    density,
    setDensity,
    fontSize,
    setFontSize,
    highContrast,
    setHighContrast,
    reducedMotion,
    setReducedMotion,
  } = useTheme();

  const validSection = sections.some((section) => section.id === params.section);
  const activeSection = (validSection ? params.section : 'general') as SettingsSection;
  const basePath = location.pathname.startsWith('/admin/') ? '/admin/settings' : '/settings';
  const isCustomer = user?.role_name === 'Customer';
  const isAdmin = Boolean(user && user.role_name !== 'Customer');

  const [searchQuery, setSearchQuery] = useState('');
  const [saved, setSaved] = useState<string | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profile, setProfile] = useState<Customer | null>(null);
  const [profileForm, setProfileForm] = useState({
    firstName: customerProfile?.first_name || user?.first_name || '',
    lastName: customerProfile?.last_name || user?.last_name || '',
    phone: customerProfile?.phone || '',
    businessName: customerProfile?.business_name || '',
  });

  const [emailChangeOpen, setEmailChangeOpen] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailChallenge, setEmailChallenge] = useState<OTPChallenge | null>(null);
  const [emailOtp, setEmailOtp] = useState('');
  const [emailSending, setEmailSending] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [showPasswords, setShowPasswords] = useState(false);

  const [orderUpdates, setOrderUpdates] = useState(() => readPreference('imanya-notify-orders', true));
  const [orderStatus, setOrderStatus] = useState(() => readPreference('imanya-notify-order-status', true));
  const [promotions, setPromotions] = useState(() => readPreference('imanya-notify-offers', false));
  const [emailNotifications, setEmailNotifications] = useState(() => readPreference('imanya-notify-email', true));
  const [securityAlerts, setSecurityAlerts] = useState(() => readPreference('imanya-notify-security', true));
  const [systemNotifications, setSystemNotifications] = useState(() => readPreference('imanya-notify-system', true));
  const [profileVisibility, setProfileVisibility] = useState(() => readPreference('imanya-private-profile', true));
  const [activityData, setActivityData] = useState(() => readPreference('imanya-share-activity', false));

  const [language] = useState('English (Sri Lanka)');
  const [currency] = useState('LKR');
  const [dateFormat, setDateFormat] = useState(() => readTextPreference('imanya-date-format', 'DD/MM/YYYY'));
  const [timeFormat, setTimeFormat] = useState(() => readTextPreference('imanya-time-format', '24-hour'));

  useEffect(() => {
    if (!isCustomer) return;
    let active = true;
    setProfileLoading(true);
    customerApi.getProfile()
      .then((response) => {
        if (!active) return;
        if (response.success && response.data) {
          setProfile(response.data);
          setProfileForm({
            firstName: response.data.first_name || user?.first_name || '',
            lastName: response.data.last_name || user?.last_name || '',
            phone: response.data.phone || '',
            businessName: response.data.business_name || '',
          });
        }
      })
      .catch(() => {
        if (active) setProfileError('Profile details could not be loaded. Account settings remain available.');
      })
      .finally(() => {
        if (active) setProfileLoading(false);
      });
    return () => { active = false; };
  }, [isCustomer, user?.first_name, user?.last_name]);

  const filteredSections = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return sections;
    return sections.filter((section) =>
      `${section.label} ${section.description}`.toLowerCase().includes(query)
    );
  }, [searchQuery]);

  const flashSaved = (message: string) => {
    setSaved(message);
    window.setTimeout(() => setSaved(null), 2600);
  };

  const saveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    setProfileError(null);
    if (!profileForm.firstName.trim() || !profileForm.lastName.trim()) {
      setProfileError('First name and last name are required.');
      return;
    }
    setProfileSaving(true);
    try {
      const response = await customerApi.updateProfile({
        first_name: profileForm.firstName.trim(),
        last_name: profileForm.lastName.trim(),
        phone: profileForm.phone.trim(),
        business_name: profileForm.businessName.trim(),
        email: profile?.email,
        residential_address: profile?.residential_address,
        delivery_address: profile?.delivery_address,
        res_house_no: profile?.res_house_no,
        res_street: profile?.res_street,
        res_city: profile?.res_city,
        res_district: profile?.res_district,
        res_postal_code: profile?.res_postal_code,
        delivery_same_as_residential: profile?.delivery_same_as_residential ?? true,
        del_recipient_name: profile?.del_recipient_name,
        del_phone: profile?.del_phone,
        del_house_no: profile?.del_house_no,
        del_street: profile?.del_street,
        del_city: profile?.del_city,
        del_district: profile?.del_district,
        del_postal_code: profile?.del_postal_code,
      });
      if (response.success && response.data) {
        setProfile(response.data);
        syncCustomerSession(
          { first_name: response.data.first_name, last_name: response.data.last_name },
          { first_name: response.data.first_name, last_name: response.data.last_name, phone: response.data.phone, business_name: response.data.business_name }
        );
        flashSaved('Profile updated successfully');
      }
    } catch (error: any) {
      setProfileError(error?.response?.data?.error?.message || 'Unable to update profile');
    } finally {
      setProfileSaving(false);
    }
  };

  const initiateEmailChange = async () => {
    const email = newEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setEmailError('Enter a valid email address.');
      return;
    }
    if (email === (profile?.email || user?.email || '').toLowerCase()) {
      setEmailError('Enter an email address different from the current address.');
      return;
    }
    setEmailSending(true);
    setEmailError(null);
    try {
      const response = await customerApi.initiateEmailChange(email);
      if (response.success && response.data) setEmailChallenge(response.data);
      else setEmailError(response.error?.message || 'Unable to send the verification code.');
    } catch (error: any) {
      setEmailError(error?.response?.data?.error?.message || 'Unable to send the verification code.');
    } finally {
      setEmailSending(false);
    }
  };

  const verifyEmailChange = async () => {
    if (!emailChallenge) return;
    if (!/^\d{6}$/.test(emailOtp)) {
      setEmailError('Enter the complete 6-digit verification code.');
      return;
    }
    setEmailSending(true);
    setEmailError(null);
    try {
      const response = await customerApi.verifyEmailChange({
        verification_id: emailChallenge.verification_id,
        new_email: emailChallenge.email,
        otp: emailOtp,
      });
      if (response.success && response.data) {
        setProfile(response.data);
        syncCustomerSession(
          { email: response.data.email },
          { email: response.data.email }
        );
        setEmailChangeOpen(false);
        setEmailChallenge(null);
        setEmailOtp('');
        setNewEmail('');
        flashSaved('Email address verified and updated');
      } else {
        setEmailError(response.error?.message || 'Unable to verify the email address.');
      }
    } catch (error: any) {
      setEmailError(error?.response?.data?.error?.message || 'Unable to verify the email address.');
    } finally {
      setEmailSending(false);
    }
  };

  const resendEmailChange = async () => {
    if (!emailChallenge) return;
    setEmailSending(true);
    setEmailError(null);
    try {
      const response = await customerApi.resendEmailChangeOTP(emailChallenge.verification_id);
      if (response.success && response.data) {
        setEmailChallenge(response.data);
        flashSaved('A new verification code was sent');
      } else {
        setEmailError(response.error?.message || 'Unable to resend the verification code.');
      }
    } catch (error: any) {
      setEmailError(error?.response?.data?.error?.message || 'Unable to resend the verification code.');
    } finally {
      setEmailSending(false);
    }
  };

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setPasswordError(null);
    if (!passwordForm.currentPassword) {
      setPasswordError('Enter your current password.');
      return;
    }
    if (passwordForm.newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters.');
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordError('New password and confirmation do not match.');
      return;
    }
    if (passwordForm.currentPassword === passwordForm.newPassword) {
      setPasswordError('New password must be different from your current password.');
      return;
    }
    if (!window.confirm('Change this account password?')) return;
    setPasswordSaving(true);
    try {
      const response = await authApi.changeOwnPassword({
        current_password: passwordForm.currentPassword,
        new_password: passwordForm.newPassword,
        confirm_password: passwordForm.confirmPassword,
      });
      if (response.success) {
        setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
        flashSaved('Password changed successfully');
      } else {
        setPasswordError(response.error?.message || 'Unable to change password');
      }
    } catch (error: any) {
      setPasswordError(error?.response?.data?.error?.message || 'Unable to change password');
    } finally {
      setPasswordSaving(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-3 py-5 sm:px-6 sm:py-8 lg:px-8">
      <div className="mb-5 sm:mb-7">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#2C6291]">Imanya Account</p>
        <h1 className="mt-1 text-2xl font-black text-slate-900 dark:text-white sm:text-3xl">Settings</h1>
      </div>

      {saved && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
          <Check className="h-4 w-4" /> {saved}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-[230px_minmax(0,1fr)] lg:gap-6">
        <aside>
          <div className="relative mb-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search settings"
              className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 outline-none focus:border-[#2C6291] focus:ring-2 focus:ring-[#2C6291]/15 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          <nav className="flex gap-2 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-2 dark:border-slate-800 dark:bg-slate-900 lg:block lg:space-y-1" aria-label="Settings sections">
            {filteredSections.map((section) => {
              const Icon = section.icon;
              const active = section.id === activeSection;
              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => navigate(`${basePath}/${section.id}`)}
                  className={`flex min-w-[150px] items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors lg:w-full ${
                    active
                      ? 'bg-[#EBF2F7] text-[#2C6291] dark:bg-slate-800 dark:text-blue-200'
                      : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold">{section.label}</span>
                    <span className="hidden truncate text-[10px] opacity-70 lg:block">{section.description}</span>
                  </span>
                  <ChevronRight className="h-3.5 w-3.5 lg:hidden" />
                </button>
              );
            })}
            {filteredSections.length === 0 && (
              <p className="px-3 py-4 text-xs text-slate-500 lg:w-full">No matching settings.</p>
            )}
          </nav>
        </aside>

        <main className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-6" data-settings-card>
          {activeSection === 'general' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <SettingsCard title="Account overview" description="Identity and role summary">
                {user ? (
                  <div className="space-y-3">
                    <ReadOnlyField label="Name" value={`${user.first_name} ${user.last_name}`.trim()} />
                    <ReadOnlyField label="Email" value={user.email} />
                    <ReadOnlyField label="Role" value={user.role_name} />
                  </div>
                ) : (
                  <InlineInfo message="Sign in to manage account settings." />
                )}
              </SettingsCard>
              {isAdmin && (
                <SettingsCard title="Admin preferences" description="Administrative tools available to your role">
                  <InlineInfo message="Only appearance and personal security settings are editable here. Operational configuration remains in its dedicated management pages." />
                </SettingsCard>
              )}
            </div>
          )}

          {activeSection === 'account' && (
            <SettingsCard title={isCustomer ? 'Customer profile' : 'Admin profile'} description="Manage the information associated with this account">
              {isCustomer ? (
                profileLoading ? (
                  <div className="py-8 text-center text-sm text-slate-500">Loading account information...</div>
                ) : (
                  <div className="space-y-6">
                    {profileError && <InlineError message={profileError} />}
                    <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                      <Avatar src={profile?.profile_photo_url} name={`${profileForm.firstName} ${profileForm.lastName}`} size="xl" />
                      <div className="flex-1">
                        <p className="text-sm font-bold text-slate-900 dark:text-slate-100">Profile picture</p>
                        <p className="mt-1 text-xs text-slate-500">JPEG, PNG or WebP. Maximum 5 MB.</p>
                        <div className="mt-3 flex gap-2">
                          <input ref={photoInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={async (event) => {
                            const file = event.target.files?.[0];
                            if (!file) return;
                            setPhotoUploading(true);
                            setProfileError(null);
                            try {
                              const response = await customerApi.uploadProfilePhoto(file);
                              if (response.success && response.data) {
                                setProfile(response.data);
                                flashSaved('Profile picture updated');
                              }
                            } catch (error: any) {
                              setProfileError(error?.response?.data?.error?.message || 'Unable to upload profile picture');
                            } finally {
                              setPhotoUploading(false);
                              event.target.value = '';
                            }
                          }} />
                          <button type="button" disabled={photoUploading} onClick={() => photoInputRef.current?.click()} className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">
                            <Camera className="h-4 w-4" /> {photoUploading ? 'Uploading...' : 'Upload'}
                          </button>
                          {profile?.profile_photo_url && (
                            <button type="button" onClick={async () => {
                              if (!window.confirm('Remove your profile picture?')) return;
                              try {
                                const response = await customerApi.removeProfilePhoto();
                                if (response.success && response.data) {
                                  setProfile(response.data);
                                  flashSaved('Profile picture removed');
                                }
                              } catch (error: any) {
                                setProfileError(error?.response?.data?.error?.message || 'Unable to remove profile picture');
                              }
                            }} className="inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30">
                              <Trash2 className="h-4 w-4" /> Remove
                            </button>
                          )}
                        </div>
                      </div>
                    </div>

                    <form onSubmit={saveProfile} className="space-y-4">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <TextField label="First name" value={profileForm.firstName} onChange={(value) => setProfileForm({ ...profileForm, firstName: value })} required />
                        <TextField label="Last name" value={profileForm.lastName} onChange={(value) => setProfileForm({ ...profileForm, lastName: value })} required />
                        <TextField label="Phone" value={profileForm.phone} onChange={(value) => setProfileForm({ ...profileForm, phone: value })} />
                        <TextField label="Business name" value={profileForm.businessName} onChange={(value) => setProfileForm({ ...profileForm, businessName: value })} />
                      </div>
                      <ActionRow>
                        <button type="button" onClick={() => setProfileForm({
                          firstName: profile?.first_name || user?.first_name || '',
                          lastName: profile?.last_name || user?.last_name || '',
                          phone: profile?.phone || '',
                          businessName: profile?.business_name || '',
                        })} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200">Cancel</button>
                        <SaveButton saving={profileSaving} label="Save profile" />
                      </ActionRow>
                    </form>

                    <div className="border-t border-slate-100 pt-5 dark:border-slate-800">
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold text-slate-900 dark:text-slate-100">Email address</p>
                          <p className="mt-1 text-xs text-slate-500">{profile?.email || user?.email}</p>
                        </div>
                        <button type="button" onClick={() => { setEmailChangeOpen(true); setEmailChallenge(null); setEmailError(null); }} className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-[#2C6291] dark:border-slate-700">Change email</button>
                      </div>
                      {emailChangeOpen && (
                        <EmailChangePanel
                          newEmail={newEmail}
                          setNewEmail={setNewEmail}
                          challenge={emailChallenge}
                          otp={emailOtp}
                          setOtp={setEmailOtp}
                          sending={emailSending}
                          error={emailError}
                          onInitiate={initiateEmailChange}
                          onVerify={verifyEmailChange}
                          onResend={resendEmailChange}
                          onCancel={() => { setEmailChangeOpen(false); setEmailChallenge(null); setEmailOtp(''); setNewEmail(''); setEmailError(null); }}
                        />
                      )}
                    </div>
                  </div>
                )
              ) : (
                <div className="grid gap-4 sm:grid-cols-2">
                  <ReadOnlyField label="Name" value={`${user?.first_name || ''} ${user?.last_name || ''}`.trim()} />
                  <ReadOnlyField label="Email" value={user?.email || 'Not available'} />
                  <ReadOnlyField label="Username" value={user?.username || 'Not available'} />
                  <ReadOnlyField label="Role" value={user?.role_name || 'Not available'} />
                </div>
              )}
            </SettingsCard>
          )}

          {activeSection === 'appearance' && (
            <SettingsCard title="Appearance" description="Changes apply immediately and remain saved on this device">
              <div className="space-y-6">
                <div>
                  <Subheading>Theme</Subheading>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {([
                      { value: 'light', label: 'Light', icon: Sun },
                      { value: 'dark', label: 'Dark', icon: Moon },
                      { value: 'system', label: 'System default', icon: Monitor },
                    ] as Array<{ value: ThemePreference; label: string; icon: React.ElementType }>).map((option) => {
                      const Icon = option.icon;
                      const selected = theme === option.value;
                      return (
                        <button key={option.value} type="button" aria-pressed={selected} onClick={() => { setTheme(option.value); flashSaved(`${option.label} theme applied`); }} className={`rounded-xl border p-4 text-left ${selected ? 'border-[#2C6291] bg-[#EBF2F7] text-[#2C6291] dark:border-blue-400 dark:bg-slate-800 dark:text-blue-200' : 'border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200'}`}>
                          <Icon className="mb-3 h-5 w-5" />
                          <span className="flex items-center justify-between text-sm font-bold">{option.label}{selected && <Check className="h-4 w-4" />}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <ChoiceSetting label="Interface density" options={[
                  { value: 'comfortable', label: 'Comfortable' },
                  { value: 'compact', label: 'Compact' },
                ]} value={density} onChange={(value) => { setDensity(value as InterfaceDensity); flashSaved('Interface density saved'); }} />
                <ChoiceSetting label="Font size" options={[
                  { value: 'small', label: 'Small' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'large', label: 'Large' },
                ]} value={fontSize} onChange={(value) => { setFontSize(value as InterfaceFontSize); flashSaved('Font size saved'); }} />
              </div>
            </SettingsCard>
          )}

          {activeSection === 'notifications' && (
            <SettingsCard title="Notification preferences" description="Saved locally for this browser">
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                <ToggleRow label="Email notifications" description="Account and order summaries by email" checked={emailNotifications} onChange={setEmailNotifications} />
                <ToggleRow label="Order updates" description="Notifications when orders are created or changed" checked={orderUpdates} onChange={setOrderUpdates} />
                <ToggleRow label="Order status notifications" description="Confirmation, dispatch and delivery updates" checked={orderStatus} onChange={setOrderStatus} />
                <ToggleRow label="Promotional notifications" description="Discounts and featured product announcements" checked={promotions} onChange={setPromotions} />
                <ToggleRow label="Security alerts" description="Important account security messages" checked={securityAlerts} onChange={setSecurityAlerts} />
                <ToggleRow label="System notifications" description="Maintenance and service announcements" checked={systemNotifications} onChange={setSystemNotifications} />
              </div>
              <ActionRow>
                <button type="button" onClick={() => {
                  setEmailNotifications(readPreference('imanya-notify-email', true));
                  setOrderUpdates(readPreference('imanya-notify-orders', true));
                  setOrderStatus(readPreference('imanya-notify-order-status', true));
                  setPromotions(readPreference('imanya-notify-offers', false));
                  setSecurityAlerts(readPreference('imanya-notify-security', true));
                  setSystemNotifications(readPreference('imanya-notify-system', true));
                }} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200">Cancel</button>
                <button type="button" onClick={() => {
                  const values: Record<string, boolean> = {
                    'imanya-notify-email': emailNotifications,
                    'imanya-notify-orders': orderUpdates,
                    'imanya-notify-order-status': orderStatus,
                    'imanya-notify-offers': promotions,
                    'imanya-notify-security': securityAlerts,
                    'imanya-notify-system': systemNotifications,
                  };
                  Object.entries(values).forEach(([key, value]) => localStorage.setItem(key, String(value)));
                  flashSaved('Notification preferences saved');
                }} className="rounded-xl bg-[#2C6291] px-4 py-2.5 text-sm font-bold text-white">Save preferences</button>
              </ActionRow>
            </SettingsCard>
          )}

          {activeSection === 'security' && (
            <SettingsCard title="Security & Privacy" description="Protect account access and control privacy preferences">
              {user ? (
                <div className="space-y-6">
                  <form onSubmit={changePassword} className="max-w-xl space-y-4">
                    <Subheading>Password</Subheading>
                    {passwordError && <InlineError message={passwordError} />}
                    <TextField label="Current password" type={showPasswords ? 'text' : 'password'} value={passwordForm.currentPassword} onChange={(value) => setPasswordForm({ ...passwordForm, currentPassword: value })} required />
                    <TextField label="New password" type={showPasswords ? 'text' : 'password'} value={passwordForm.newPassword} onChange={(value) => setPasswordForm({ ...passwordForm, newPassword: value })} required />
                    <TextField label="Confirm new password" type={showPasswords ? 'text' : 'password'} value={passwordForm.confirmPassword} onChange={(value) => setPasswordForm({ ...passwordForm, confirmPassword: value })} required />
                    <button type="button" onClick={() => setShowPasswords((visible) => !visible)} className="inline-flex items-center gap-2 text-xs font-bold text-[#2C6291]">
                      {showPasswords ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      {showPasswords ? 'Hide passwords' : 'Show passwords'}
                    </button>
                    <ActionRow>
                      <button type="button" onClick={() => { setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' }); setPasswordError(null); }} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200">Cancel</button>
                      <SaveButton saving={passwordSaving} label="Change password" />
                    </ActionRow>
                  </form>

                  <div className="border-t border-slate-100 pt-5 dark:border-slate-800">
                    <Subheading>Active session</Subheading>
                    <div className="flex items-center justify-between rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"><ShieldCheck className="h-5 w-5" /></div>
                        <div><p className="text-sm font-bold text-slate-900 dark:text-slate-100">Current browser session</p><p className="text-xs text-slate-500">Active on this device</p></div>
                      </div>
                      <button type="button" onClick={() => {
                        if (!window.confirm('Log out of this account now?')) return;
                        logout();
                        navigate('/login');
                      }} className="inline-flex items-center gap-2 rounded-xl border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/30"><LogOut className="h-4 w-4" /> Log out</button>
                    </div>
                    <p className="mt-3 text-xs text-slate-500">Other-session management is not available in the current account service.</p>
                  </div>

                  <div className="border-t border-slate-100 pt-5 dark:border-slate-800">
                    <Subheading>Privacy</Subheading>
                    <ToggleRow label="Private profile" description="Limit profile visibility in customer-facing experiences" checked={profileVisibility} onChange={setProfileVisibility} />
                    <ToggleRow label="Usage activity" description="Allow local preference history to improve this device experience" checked={activityData} onChange={setActivityData} />
                    <ActionRow>
                      <button type="button" onClick={() => {
                        setProfileVisibility(readPreference('imanya-private-profile', true));
                        setActivityData(readPreference('imanya-share-activity', false));
                      }} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200">Cancel</button>
                      <button type="button" onClick={() => {
                        localStorage.setItem('imanya-private-profile', String(profileVisibility));
                        localStorage.setItem('imanya-share-activity', String(activityData));
                        flashSaved('Privacy preferences saved');
                      }} className="rounded-xl bg-[#2C6291] px-4 py-2.5 text-sm font-bold text-white">Save privacy</button>
                    </ActionRow>
                  </div>
                </div>
              ) : <InlineInfo message="Sign in to manage security settings." />}
            </SettingsCard>
          )}

          {activeSection === 'region' && (
            <SettingsCard title="Language & Region" description="Supported locale preferences for Imanya in Sri Lanka">
              <div className="grid gap-4 sm:grid-cols-2">
                <ReadOnlyField label="Language" value={language} />
                <ReadOnlyField label="Currency" value="Sri Lankan Rupee (LKR)" />
                <ChoiceSetting label="Date format" options={[
                  { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY' },
                  { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD' },
                ]} value={dateFormat} onChange={setDateFormat} />
                <ChoiceSetting label="Time format" options={[
                  { value: '24-hour', label: '24-hour' },
                  { value: '12-hour', label: '12-hour' },
                ]} value={timeFormat} onChange={setTimeFormat} />
              </div>
              <ActionRow>
                <button type="button" onClick={() => {
                  setDateFormat(readTextPreference('imanya-date-format', 'DD/MM/YYYY'));
                  setTimeFormat(readTextPreference('imanya-time-format', '24-hour'));
                }} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200">Cancel</button>
                <button type="button" onClick={() => {
                  localStorage.setItem('imanya-date-format', dateFormat);
                  localStorage.setItem('imanya-time-format', timeFormat);
                  flashSaved('Regional preferences saved');
                }} className="rounded-xl bg-[#2C6291] px-4 py-2.5 text-sm font-bold text-white">Save region</button>
              </ActionRow>
            </SettingsCard>
          )}

          {activeSection === 'accessibility' && (
            <SettingsCard title="Accessibility" description="Adjust readability and motion for this device">
              <ChoiceSetting label="Font size" options={[
                { value: 'small', label: 'Small' },
                { value: 'medium', label: 'Medium' },
                { value: 'large', label: 'Large' },
              ]} value={fontSize} onChange={(value) => setFontSize(value as InterfaceFontSize)} />
              <div className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                <ToggleRow label="High contrast" description="Increase border and control visibility" checked={highContrast} onChange={setHighContrast} />
                <ToggleRow label="Reduced motion" description="Minimize interface animations and transitions" checked={reducedMotion} onChange={setReducedMotion} />
              </div>
              <InlineInfo message="All controls remain keyboard accessible with visible focus states." />
            </SettingsCard>
          )}

          {activeSection === 'help' && (
            <SettingsCard title="Help & About" description="Support information and application details">
              <div className="grid gap-4 sm:grid-cols-2">
                <HelpCard title="Contact support" text="WhatsApp +94 76 661 1606" href="https://wa.me/message/DP4D3LSUQPX6L1" />
                <HelpCard title="Email support" text="Imanyafancygoods@gmail.com" href="mailto:Imanyafancygoods@gmail.com" />
                <ReadOnlyField label="Application" value="Imanya Fancy Goods" />
                <ReadOnlyField label="Version" value="1.0.0" />
                <HelpCard title="Customer terms" text="Registration terms and conditions" href="/register" />
                <HelpCard title="Shipping information" text="Delivery and coverage details" href="/shipping" />
              </div>
            </SettingsCard>
          )}
        </main>
      </div>
    </div>
  );
};

const SettingsCard: React.FC<{ title: string; description: string; children: React.ReactNode }> = ({
  title,
  description,
  children,
}) => (
  <section>
    <div className="mb-5 border-b border-slate-100 pb-4 dark:border-slate-800">
      <h2 className="text-lg font-black text-slate-900 dark:text-white">{title}</h2>
      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{description}</p>
    </div>
    {children}
  </section>
);

const Subheading: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h3 className="mb-3 text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">{children}</h3>
);

const ReadOnlyField: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 dark:border-slate-700 dark:bg-slate-950">
    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">{label}</p>
    <p className="mt-1 break-words text-sm font-semibold text-slate-900 dark:text-slate-100">{value}</p>
  </div>
);

const TextField: React.FC<{
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  required?: boolean;
}> = ({ label, value, onChange, type = 'text', required }) => (
  <label className="block">
    <span className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">{label}</span>
    <input
      type={type}
      value={value}
      required={required}
      autoComplete={type === 'password' ? 'current-password' : undefined}
      onChange={(event) => onChange(event.target.value)}
      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition-colors focus:border-[#2C6291] focus:ring-2 focus:ring-[#2C6291]/15 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
    />
  </label>
);

const SaveButton: React.FC<{ saving: boolean; label: string }> = ({ saving, label }) => (
  <button type="submit" disabled={saving} className="rounded-xl bg-[#2C6291] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#235077] disabled:cursor-not-allowed disabled:opacity-60">
    {saving ? 'Saving...' : label}
  </button>
);

const ActionRow: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="mt-5 flex flex-wrap items-center justify-end gap-2">{children}</div>
);

const InlineError: React.FC<{ message: string }> = ({ message }) => (
  <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">{message}</div>
);

const InlineInfo: React.FC<{ message: string }> = ({ message }) => (
  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">{message}</div>
);

const ToggleRow: React.FC<{
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}> = ({ label, description, checked, onChange }) => (
  <label className="flex cursor-pointer items-center justify-between gap-4 py-4">
    <span>
      <span className="block text-sm font-bold text-slate-900 dark:text-slate-100">{label}</span>
      <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{description}</span>
    </span>
    <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} className="h-5 w-5 rounded border-slate-300 accent-[#2C6291]" />
  </label>
);

const ChoiceSetting: React.FC<{
  label: string;
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}> = ({ label, value, options, onChange }) => (
  <div>
    <Subheading>{label}</Subheading>
    <div className="grid gap-2 sm:grid-cols-3">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`rounded-xl border px-3 py-2.5 text-sm font-bold ${
            value === option.value
              ? 'border-[#2C6291] bg-[#EBF2F7] text-[#2C6291] dark:border-blue-400 dark:bg-slate-800 dark:text-blue-200'
              : 'border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  </div>
);

const EmailChangePanel: React.FC<{
  newEmail: string;
  setNewEmail: (value: string) => void;
  challenge: OTPChallenge | null;
  otp: string;
  setOtp: (value: string) => void;
  sending: boolean;
  error: string | null;
  onInitiate: () => void;
  onVerify: () => void;
  onResend: () => void;
  onCancel: () => void;
}> = ({ newEmail, setNewEmail, challenge, otp, setOtp, sending, error, onInitiate, onVerify, onResend, onCancel }) => (
  <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-950">
    {error && <div className="mb-3"><InlineError message={error} /></div>}
    {!challenge ? (
      <div className="space-y-3">
        <TextField label="New email address" type="email" value={newEmail} onChange={setNewEmail} required />
        <ActionRow>
          <button type="button" onClick={onCancel} className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200">Cancel</button>
          <button type="button" disabled={sending || !newEmail.trim()} onClick={onInitiate} className="inline-flex items-center gap-2 rounded-xl bg-[#2C6291] px-3 py-2 text-xs font-bold text-white disabled:opacity-60"><Mail className="h-4 w-4" /> {sending ? 'Sending...' : 'Send verification code'}</button>
        </ActionRow>
      </div>
    ) : (
      <div className="space-y-3">
        <p className="text-xs text-slate-500">Enter the 6-digit code sent to <strong className="text-slate-700 dark:text-slate-200">{challenge.email}</strong>.</p>
        <TextField label="Verification code" value={otp} onChange={(value) => setOtp(value.replace(/[^0-9]/g, '').slice(0, 6))} required />
        <ActionRow>
          <button type="button" onClick={onResend} disabled={sending} className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200">Resend code</button>
          <button type="button" onClick={onCancel} className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200">Cancel</button>
          <button type="button" disabled={sending || otp.length !== 6} onClick={onVerify} className="rounded-xl bg-[#2C6291] px-3 py-2 text-xs font-bold text-white disabled:opacity-60">Verify email</button>
        </ActionRow>
      </div>
    )}
  </div>
);

const HelpCard: React.FC<{ title: string; text: string; href: string }> = ({ title, text, href }) => (
  <a
    href={href}
    target={href.startsWith('http') ? '_blank' : undefined}
    rel={href.startsWith('http') ? 'noopener noreferrer' : undefined}
    className="rounded-xl border border-slate-200 p-4 transition-colors hover:border-[#2C6291]/40 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
  >
    <p className="text-xs font-black uppercase tracking-wider text-[#2C6291]">{title}</p>
    <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-200">{text}</p>
  </a>
);
