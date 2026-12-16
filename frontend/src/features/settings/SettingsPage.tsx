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
import { CONTACT } from '../../config/store';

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
    seasonalEffects,
    setSeasonalEffects,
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

  // Phones show the sections as a sideways-scrolling row: keep the open one in view.
  const tabsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = tabsRef.current;
    const tab = nav?.querySelector<HTMLElement>('[data-active]');
    if (!nav || !tab || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollTo({ left: tab.offsetLeft - nav.offsetLeft - 12, behavior: 'smooth' });
  }, [activeSection]);

  const activeMeta = sections.find((section) => section.id === activeSection) ?? sections[0];
  const displayName = `${user?.first_name || ''} ${user?.last_name || ''}`.trim() || 'Guest';
  const avatarSrc = profile?.profile_photo_url;

  return (
    <div className="mx-auto w-full max-w-6xl px-3 py-6 sm:px-6 sm:py-10 lg:px-8">
      <header className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-3xl">Settings</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Manage your account, preferences and security.</p>
        </div>
        {user && (
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm dark:border-[#303030] dark:bg-[#161616]">
            <Avatar src={avatarSrc} name={displayName} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{displayName}</p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user.role_name}</p>
            </div>
          </div>
        )}
      </header>

      {saved && (
        <div
          role="status"
          className="fixed left-1/2 top-20 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm font-medium text-slate-800 shadow-lg dark:border-emerald-900 dark:bg-[#161616] dark:text-slate-100"
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white">
            <Check className="h-3 w-3" />
          </span>
          {saved}
        </div>
      )}

      {/* grid-cols-1 keeps the column at the screen width on phones: without it the row of
          section tabs sets the column width and the whole page becomes wider than the screen. */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[240px_minmax(0,1fr)] lg:gap-8">
        <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          <div className="relative mb-3 hidden lg:block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search settings"
              aria-label="Search settings"
              className={`${inputClass} pl-9`}
            />
          </div>
          <nav
            ref={tabsRef}
            aria-label="Settings sections"
            className="-mx-3 snap-x scroll-px-3 flex gap-1.5 overflow-x-auto px-3 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:pb-0"
          >
            {filteredSections.map((section) => {
              const Icon = section.icon;
              const active = section.id === activeSection;
              return (
                <button
                  key={section.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  data-active={active || undefined}
                  onClick={() => navigate(`${basePath}/${section.id}`)}
                  className={`group flex shrink-0 snap-start items-center gap-2.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-sm font-medium transition-colors lg:w-full lg:rounded-lg lg:border-0 lg:py-2.5 ${
                    active
                      ? 'border-[#2C6291] bg-[#2C6291] text-white lg:bg-[#EBF2F7] lg:text-[#2C6291] dark:lg:bg-[#1c2733] dark:lg:text-blue-200'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:border-[#303030] dark:bg-transparent dark:text-slate-300 dark:hover:bg-[#1c1c1c] dark:hover:text-white lg:bg-transparent'
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? '' : 'text-slate-400 group-hover:text-slate-600 dark:group-hover:text-slate-200'}`} />
                  <span>{section.label}</span>
                </button>
              );
            })}
            {filteredSections.length === 0 && (
              <p className="px-3 py-4 text-sm text-slate-500">No matching settings.</p>
            )}
          </nav>
        </aside>

        <section
          aria-labelledby="settings-section-title"
          className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-[#303030] dark:bg-[#161616]"
        >
          <div className="flex items-start gap-4 border-b border-slate-200 px-5 py-5 dark:border-[#303030] sm:px-7">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EBF2F7] text-[#2C6291] dark:bg-[#1c2733] dark:text-blue-200">
              <activeMeta.icon className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 id="settings-section-title" className="text-lg font-semibold text-slate-900 dark:text-white">{activeMeta.label}</h2>
              <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{activeMeta.description}</p>
            </div>
          </div>

          <div className="px-5 py-6 sm:px-7" data-settings-card>
            {activeSection === 'general' && (
              <div className="space-y-8">
                {user ? (
                  <div className="flex flex-col gap-4 rounded-xl border border-slate-200 p-5 dark:border-[#303030] sm:flex-row sm:items-center">
                    <Avatar src={avatarSrc} name={displayName} size="lg" />
                    <div className="min-w-0 flex-1">
                      <p className="text-base font-semibold text-slate-900 dark:text-white">{displayName}</p>
                      <p className="mt-0.5 truncate text-sm text-slate-500 dark:text-slate-400">{user.email}</p>
                      <span className="mt-2 inline-flex items-center rounded-full bg-[#EBF2F7] px-2.5 py-0.5 text-xs font-medium text-[#2C6291] dark:bg-[#1c2733] dark:text-blue-200">
                        {user.role_name}
                      </span>
                    </div>
                    <button type="button" onClick={() => navigate(`${basePath}/account`)} className={btnSecondary}>
                      Edit profile
                    </button>
                  </div>
                ) : (
                  <InlineInfo message="Sign in to manage account settings." />
                )}

                <SettingsGroup title="Quick access">
                  <div className="grid gap-3 sm:grid-cols-2">
                    {sections.filter((section) => section.id !== 'general').map((section) => {
                      const Icon = section.icon;
                      return (
                        <button
                          key={section.id}
                          type="button"
                          onClick={() => navigate(`${basePath}/${section.id}`)}
                          className="group flex items-center gap-3 rounded-xl border border-slate-200 p-4 text-left transition-colors hover:border-[#2C6291]/40 hover:bg-slate-50 dark:border-[#303030] dark:hover:bg-[#1c1c1c]"
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 group-hover:bg-[#EBF2F7] group-hover:text-[#2C6291] dark:bg-[#222222] dark:text-slate-300">
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{section.label}</span>
                            <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{section.description}</span>
                          </span>
                          <ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5" />
                        </button>
                      );
                    })}
                  </div>
                </SettingsGroup>

                {isAdmin && (
                  <InlineInfo message="Only appearance and personal security settings are editable here. Operational configuration remains in its dedicated management pages." />
                )}
              </div>
            )}

            {activeSection === 'account' && (
              isCustomer ? (
                profileLoading ? (
                  <div className="py-12 text-center text-sm text-slate-500">Loading account information...</div>
                ) : (
                  <div className="space-y-8">
                    {profileError && <InlineError message={profileError} />}

                    <SettingsGroup title="Profile picture" description="JPEG, PNG or WebP. Maximum 5 MB.">
                      <div className="flex flex-wrap items-center gap-5">
                        <Avatar src={avatarSrc} name={`${profileForm.firstName} ${profileForm.lastName}`} size="xl" />
                        <div className="flex flex-wrap gap-2">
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
                          <button type="button" disabled={photoUploading} onClick={() => photoInputRef.current?.click()} className={btnSecondary}>
                            <Camera className="h-4 w-4" /> {photoUploading ? 'Uploading...' : 'Upload new photo'}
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
                            }} className={btnGhostDanger}>
                              <Trash2 className="h-4 w-4" /> Remove
                            </button>
                          )}
                        </div>
                      </div>
                    </SettingsGroup>

                    <form onSubmit={saveProfile}>
                      <SettingsGroup title="Personal details" description="Used on your orders and invoices.">
                        <div className="grid gap-4 sm:grid-cols-2">
                          <TextField label="First name" value={profileForm.firstName} onChange={(value) => setProfileForm({ ...profileForm, firstName: value })} required />
                          <TextField label="Last name" value={profileForm.lastName} onChange={(value) => setProfileForm({ ...profileForm, lastName: value })} required />
                          <TextField label="Phone" value={profileForm.phone} onChange={(value) => setProfileForm({ ...profileForm, phone: value })} />
                          <TextField label="Business name" value={profileForm.businessName} onChange={(value) => setProfileForm({ ...profileForm, businessName: value })} />
                        </div>
                      </SettingsGroup>
                      <ActionRow>
                        <button type="button" onClick={() => setProfileForm({
                          firstName: profile?.first_name || user?.first_name || '',
                          lastName: profile?.last_name || user?.last_name || '',
                          phone: profile?.phone || '',
                          businessName: profile?.business_name || '',
                        })} className={btnSecondary}>Cancel</button>
                        <SaveButton saving={profileSaving} label="Save profile" />
                      </ActionRow>
                    </form>

                    <SettingsGroup title="Email address" description="A verification code is sent to the new address before it changes.">
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3 dark:border-[#303030]">
                        <div className="flex min-w-0 items-center gap-3">
                          <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                          <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{profile?.email || user?.email}</span>
                        </div>
                        {!emailChangeOpen && (
                          <button type="button" onClick={() => { setEmailChangeOpen(true); setEmailChallenge(null); setEmailError(null); }} className={btnSecondary}>Change email</button>
                        )}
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
                    </SettingsGroup>
                  </div>
                )
              ) : (
                <SettingsGroup title="Admin profile" description="Contact a Super Administrator to change these details.">
                  <dl className="grid gap-4 sm:grid-cols-2">
                    <ReadOnlyField label="Name" value={displayName} />
                    <ReadOnlyField label="Email" value={user?.email || 'Not available'} />
                    <ReadOnlyField label="Username" value={user?.username || 'Not available'} />
                    <ReadOnlyField label="Role" value={user?.role_name || 'Not available'} />
                  </dl>
                </SettingsGroup>
              )
            )}

            {activeSection === 'appearance' && (
              <div className="space-y-8">
                <SettingsGroup title="Theme" description="Changes apply immediately and are saved on this device.">
                  <div className="grid grid-cols-3 gap-2 sm:gap-3">
                    {([
                      // Hex values on purpose: index.css remaps bg-white / bg-slate-* in dark mode,
                      // which would make the Light preview render dark.
                      { value: 'light', label: 'Light', icon: Sun, preview: 'bg-[#ffffff]', bar: 'bg-[#e2e8f0]' },
                      { value: 'dark', label: 'Dark', icon: Moon, preview: 'bg-[#111111]', bar: 'bg-[#303030]' },
                      { value: 'system', label: 'System', icon: Monitor, preview: 'bg-gradient-to-r from-white from-50% to-[#111111] to-50%', bar: 'bg-slate-400/60' },
                    ] as Array<{ value: ThemePreference; label: string; icon: React.ElementType; preview: string; bar: string }>).map((option) => {
                      const Icon = option.icon;
                      const selected = theme === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => { setTheme(option.value); flashSaved(`${option.label} theme applied`); }}
                          className={`overflow-hidden rounded-xl border-2 text-left transition-colors ${
                            selected
                              ? 'border-[#2C6291] dark:border-blue-400'
                              : 'border-slate-200 hover:border-slate-300 dark:border-[#303030] dark:hover:border-[#444444]'
                          }`}
                        >
                          <div className={`h-14 border-b border-slate-200 p-2.5 dark:border-[#303030] sm:h-20 sm:p-3 ${option.preview}`}>
                            <div className={`h-2 w-1/2 rounded ${option.bar}`} />
                            <div className={`mt-2 h-2 w-3/4 rounded ${option.bar}`} />
                            <div className={`mt-2 h-2 w-1/3 rounded ${option.bar}`} />
                          </div>
                          <div className="flex items-center justify-between gap-1 px-2 py-2 sm:px-3 sm:py-2.5">
                            <span className="flex items-center gap-1.5 text-xs font-medium sm:gap-2 sm:text-sm text-slate-800 dark:text-slate-100">
                              <Icon className="h-4 w-4 text-slate-500" /> {option.label}
                            </span>
                            {selected && (
                              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#2C6291] text-white sm:h-5 sm:w-5">
                                <Check className="h-3 w-3" />
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </SettingsGroup>

                <SettingsGroup title="Layout">
                  <SettingRows>
                    <SettingRow label="Interface density" description="Compact shows more content on screen.">
                      <Segmented
                        options={[{ value: 'comfortable', label: 'Comfortable' }, { value: 'compact', label: 'Compact' }]}
                        value={density}
                        onChange={(value) => { setDensity(value as InterfaceDensity); flashSaved('Interface density saved'); }}
                      />
                    </SettingRow>
                    <SettingRow label="Font size" description="Scales text across the app.">
                      <Segmented
                        options={[{ value: 'small', label: 'Small' }, { value: 'medium', label: 'Medium' }, { value: 'large', label: 'Large' }]}
                        value={fontSize}
                        onChange={(value) => { setFontSize(value as InterfaceFontSize); flashSaved('Font size saved'); }}
                      />
                    </SettingRow>
                  </SettingRows>
                </SettingsGroup>
              </div>
            )}

            {activeSection === 'notifications' && (
              <>
                <div className="space-y-8">
                  <SettingsGroup title="Orders" description="Saved locally for this browser.">
                    <SettingRows>
                      <ToggleRow label="Order updates" description="When orders are created or changed" checked={orderUpdates} onChange={setOrderUpdates} />
                      <ToggleRow label="Order status" description="Confirmation, dispatch and delivery updates" checked={orderStatus} onChange={setOrderStatus} />
                    </SettingRows>
                  </SettingsGroup>
                  <SettingsGroup title="General">
                    <SettingRows>
                      <ToggleRow label="Email notifications" description="Account and order summaries by email" checked={emailNotifications} onChange={setEmailNotifications} />
                      <ToggleRow label="Promotions" description="Discounts and featured product announcements" checked={promotions} onChange={setPromotions} />
                      <ToggleRow label="Security alerts" description="Important account security messages" checked={securityAlerts} onChange={setSecurityAlerts} />
                      <ToggleRow label="System notifications" description="Maintenance and service announcements" checked={systemNotifications} onChange={setSystemNotifications} />
                    </SettingRows>
                  </SettingsGroup>
                </div>
                <ActionRow>
                  <button type="button" onClick={() => {
                    setEmailNotifications(readPreference('imanya-notify-email', true));
                    setOrderUpdates(readPreference('imanya-notify-orders', true));
                    setOrderStatus(readPreference('imanya-notify-order-status', true));
                    setPromotions(readPreference('imanya-notify-offers', false));
                    setSecurityAlerts(readPreference('imanya-notify-security', true));
                    setSystemNotifications(readPreference('imanya-notify-system', true));
                  }} className={btnSecondary}>Cancel</button>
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
                  }} className={btnPrimary}>Save preferences</button>
                </ActionRow>
              </>
            )}

            {activeSection === 'security' && (
              user ? (
                <div className="space-y-10">
                  <form onSubmit={changePassword}>
                    <SettingsGroup title="Change password" description="Use at least 8 characters.">
                      <div className="max-w-md space-y-4">
                        {passwordError && <InlineError message={passwordError} />}
                        <TextField label="Current password" type={showPasswords ? 'text' : 'password'} value={passwordForm.currentPassword} onChange={(value) => setPasswordForm({ ...passwordForm, currentPassword: value })} required />
                        <TextField label="New password" type={showPasswords ? 'text' : 'password'} value={passwordForm.newPassword} onChange={(value) => setPasswordForm({ ...passwordForm, newPassword: value })} required />
                        <TextField label="Confirm new password" type={showPasswords ? 'text' : 'password'} value={passwordForm.confirmPassword} onChange={(value) => setPasswordForm({ ...passwordForm, confirmPassword: value })} required />
                        <button type="button" onClick={() => setShowPasswords((visible) => !visible)} className="inline-flex items-center gap-2 text-sm font-medium text-[#2C6291] hover:underline dark:text-blue-300">
                          {showPasswords ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          {showPasswords ? 'Hide passwords' : 'Show passwords'}
                        </button>
                      </div>
                    </SettingsGroup>
                    <ActionRow>
                      <button type="button" onClick={() => { setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' }); setPasswordError(null); }} className={btnSecondary}>Cancel</button>
                      <SaveButton saving={passwordSaving} label="Update password" />
                    </ActionRow>
                  </form>

                  <SettingsGroup title="Active session" description="Other-session management is not available yet.">
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4 dark:border-[#303030]">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-300"><ShieldCheck className="h-5 w-5" /></div>
                        <div>
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">This browser</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">Current session · Active now</p>
                        </div>
                      </div>
                      <button type="button" onClick={() => {
                        if (!window.confirm('Log out of this account now?')) return;
                        logout();
                        navigate('/login');
                      }} className={btnDangerOutline}><LogOut className="h-4 w-4" /> Log out</button>
                    </div>
                  </SettingsGroup>

                  <div>
                    <SettingsGroup title="Privacy">
                      <SettingRows>
                        <ToggleRow label="Private profile" description="Limit profile visibility in customer-facing experiences" checked={profileVisibility} onChange={setProfileVisibility} />
                        <ToggleRow label="Usage activity" description="Allow local preference history to improve this device experience" checked={activityData} onChange={setActivityData} />
                      </SettingRows>
                    </SettingsGroup>
                    <ActionRow>
                      <button type="button" onClick={() => {
                        setProfileVisibility(readPreference('imanya-private-profile', true));
                        setActivityData(readPreference('imanya-share-activity', false));
                      }} className={btnSecondary}>Cancel</button>
                      <button type="button" onClick={() => {
                        localStorage.setItem('imanya-private-profile', String(profileVisibility));
                        localStorage.setItem('imanya-share-activity', String(activityData));
                        flashSaved('Privacy preferences saved');
                      }} className={btnPrimary}>Save privacy</button>
                    </ActionRow>
                  </div>
                </div>
              ) : <InlineInfo message="Sign in to manage security settings." />
            )}

            {activeSection === 'region' && (
              <>
                <SettingsGroup title="Locale" description="Imanya currently serves customers in Sri Lanka.">
                  <SettingRows>
                    <SettingRow label="Language" description="Interface language">
                      <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{language}</span>
                    </SettingRow>
                    <SettingRow label="Currency" description="Prices are shown in this currency">
                      <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Sri Lankan Rupee ({currency})</span>
                    </SettingRow>
                    <SettingRow label="Date format">
                      <Segmented options={[{ value: 'DD/MM/YYYY', label: 'DD/MM/YYYY' }, { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD' }]} value={dateFormat} onChange={setDateFormat} />
                    </SettingRow>
                    <SettingRow label="Time format">
                      <Segmented options={[{ value: '24-hour', label: '24-hour' }, { value: '12-hour', label: '12-hour' }]} value={timeFormat} onChange={setTimeFormat} />
                    </SettingRow>
                  </SettingRows>
                </SettingsGroup>
                <ActionRow>
                  <button type="button" onClick={() => {
                    setDateFormat(readTextPreference('imanya-date-format', 'DD/MM/YYYY'));
                    setTimeFormat(readTextPreference('imanya-time-format', '24-hour'));
                  }} className={btnSecondary}>Cancel</button>
                  <button type="button" onClick={() => {
                    localStorage.setItem('imanya-date-format', dateFormat);
                    localStorage.setItem('imanya-time-format', timeFormat);
                    flashSaved('Regional preferences saved');
                  }} className={btnPrimary}>Save region</button>
                </ActionRow>
              </>
            )}

            {activeSection === 'accessibility' && (
              <div className="space-y-6">
                <SettingsGroup title="Display" description="Adjust readability and motion for this device.">
                  <SettingRows>
                    <SettingRow label="Font size" description="Scales text across the app.">
                      <Segmented
                        options={[{ value: 'small', label: 'Small' }, { value: 'medium', label: 'Medium' }, { value: 'large', label: 'Large' }]}
                        value={fontSize}
                        onChange={(value) => setFontSize(value as InterfaceFontSize)}
                      />
                    </SettingRow>
                    <ToggleRow label="High contrast" description="Increase border and control visibility" checked={highContrast} onChange={setHighContrast} />
                    <ToggleRow label="Reduced motion" description="Minimize interface animations and transitions" checked={reducedMotion} onChange={setReducedMotion} />
                    <ToggleRow label="Seasonal effects" description="Snow at Christmas, confetti at New Year" checked={seasonalEffects} onChange={setSeasonalEffects} />
                  </SettingRows>
                </SettingsGroup>
                <InlineInfo message="All controls remain keyboard accessible with visible focus states." />
              </div>
            )}

            {activeSection === 'help' && (
              <div className="space-y-8">
                <SettingsGroup title="Get support">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <HelpCard title="WhatsApp" text={CONTACT.whatsappDisplay} href={CONTACT.whatsappUrl} />
                    <HelpCard title="Email" text="Imanyafancygoods@gmail.com" href="mailto:Imanyafancygoods@gmail.com" />
                    <HelpCard title="Customer terms" text="Registration terms and conditions" href="/register" />
                    <HelpCard title="Shipping information" text="Delivery and coverage details" href="/shipping" />
                  </div>
                </SettingsGroup>
                <SettingsGroup title="About">
                  <SettingRows>
                    <SettingRow label="Application">
                      <span className="text-sm font-medium text-slate-700 dark:text-slate-200">Imanya Fancy Goods</span>
                    </SettingRow>
                    <SettingRow label="Version">
                      <span className="text-sm font-medium text-slate-700 dark:text-slate-200">1.0.0</span>
                    </SettingRow>
                  </SettingRows>
                </SettingsGroup>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};

const focusRing = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2C6291]/40 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#161616]';
const btnBase = `inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${focusRing}`;
const btnPrimary = `${btnBase} bg-[#2C6291] text-white shadow-sm hover:bg-[#235077]`;
const btnSecondary = `${btnBase} border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50 dark:border-[#303030] dark:bg-transparent dark:text-slate-200 dark:hover:bg-[#1c1c1c]`;
const btnDangerOutline = `${btnBase} border border-rose-200 bg-white text-rose-600 hover:bg-rose-50 dark:border-rose-900 dark:bg-transparent dark:text-rose-300 dark:hover:bg-rose-950/30`;
const btnGhostDanger = `${btnBase} text-rose-600 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/30`;
const inputClass = 'w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-sm outline-none transition-colors placeholder:text-slate-400 focus:border-[#2C6291] focus:ring-2 focus:ring-[#2C6291]/20 dark:border-[#3a3a3a] dark:bg-[#111111] dark:text-slate-100';

const SettingsGroup: React.FC<{ title: string; description?: string; children: React.ReactNode }> = ({
  title,
  description,
  children,
}) => (
  <div>
    <div className="mb-4">
      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
      {description && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{description}</p>}
    </div>
    {children}
  </div>
);

const SettingRows: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 dark:divide-[#303030] dark:border-[#303030]">{children}</div>
);

const SettingRow: React.FC<{ label: string; description?: string; labelId?: string; children: React.ReactNode }> = ({
  label,
  description,
  labelId,
  children,
}) => (
  <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
    <div className="min-w-0">
      <p id={labelId} className="text-sm font-medium text-slate-900 dark:text-slate-100">{label}</p>
      {description && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</p>}
    </div>
    <div className="shrink-0">{children}</div>
  </div>
);

const ReadOnlyField: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="rounded-xl border border-slate-200 px-4 py-3 dark:border-[#303030]">
    <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</dt>
    <dd className="mt-1 break-words text-sm font-medium text-slate-900 dark:text-slate-100">{value}</dd>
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
    <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">{label}</span>
    <input
      type={type}
      value={value}
      required={required}
      autoComplete={type === 'password' ? 'current-password' : undefined}
      onChange={(event) => onChange(event.target.value)}
      className={inputClass}
    />
  </label>
);

const SaveButton: React.FC<{ saving: boolean; label: string }> = ({ saving, label }) => (
  <button type="submit" disabled={saving} className={btnPrimary}>
    {saving ? 'Saving...' : label}
  </button>
);

const ActionRow: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="mt-6 flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-5 dark:border-[#303030]">{children}</div>
);

const InlineError: React.FC<{ message: string }> = ({ message }) => (
  <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">{message}</div>
);

const InlineInfo: React.FC<{ message: string }> = ({ message }) => (
  <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600 dark:border-[#303030] dark:bg-[#1a1a1a] dark:text-slate-300">{message}</div>
);

const ToggleRow: React.FC<{
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}> = ({ label, description, checked, onChange }) => {
  const labelId = `toggle-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return (
    <SettingRow label={label} description={description} labelId={labelId}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${focusRing} ${
          checked ? 'bg-[#2C6291]' : 'bg-slate-300 dark:bg-[#3a3a3a]'
        }`}
      >
        <span
          className={`inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-[22px]' : 'translate-x-0.5'}`}
        />
      </button>
    </SettingRow>
  );
};

const Segmented: React.FC<{
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (value: string) => void;
}> = ({ value, options, onChange }) => (
  <div role="radiogroup" className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-[#222222]">
    {options.map((option) => {
      const selected = value === option.value;
      return (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={selected}
          onClick={() => onChange(option.value)}
          className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${focusRing} ${
            selected
              ? 'bg-white text-slate-900 shadow-sm dark:bg-[#3a3a3a] dark:text-white'
              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          {option.label}
        </button>
      );
    })}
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
  <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#303030] dark:bg-[#1a1a1a]">
    {error && <div className="mb-3"><InlineError message={error} /></div>}
    {!challenge ? (
      <div className="max-w-md space-y-3">
        <TextField label="New email address" type="email" value={newEmail} onChange={setNewEmail} required />
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={sending || !newEmail.trim()} onClick={onInitiate} className={btnPrimary}><Mail className="h-4 w-4" /> {sending ? 'Sending...' : 'Send verification code'}</button>
          <button type="button" onClick={onCancel} className={btnSecondary}>Cancel</button>
        </div>
      </div>
    ) : (
      <div className="max-w-md space-y-3">
        <p className="text-sm text-slate-600 dark:text-slate-300">Enter the 6-digit code sent to <strong className="font-semibold text-slate-900 dark:text-white">{challenge.email}</strong>.</p>
        <TextField label="Verification code" value={otp} onChange={(value) => setOtp(value.replace(/[^0-9]/g, '').slice(0, 6))} required />
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={sending || otp.length !== 6} onClick={onVerify} className={btnPrimary}>Verify email</button>
          <button type="button" onClick={onResend} disabled={sending} className={btnSecondary}>Resend code</button>
          <button type="button" onClick={onCancel} className={btnSecondary}>Cancel</button>
        </div>
      </div>
    )}
  </div>
);

const HelpCard: React.FC<{ title: string; text: string; href: string }> = ({ title, text, href }) => (
  <a
    href={href}
    target={href.startsWith('http') ? '_blank' : undefined}
    rel={href.startsWith('http') ? 'noopener noreferrer' : undefined}
    className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-4 transition-colors hover:border-[#2C6291]/40 hover:bg-slate-50 dark:border-[#303030] dark:hover:bg-[#1c1c1c]"
  >
    <span className="min-w-0">
      <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</span>
      <span className="mt-0.5 block truncate text-sm text-slate-500 dark:text-slate-400">{text}</span>
    </span>
    <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5" />
  </a>
);
