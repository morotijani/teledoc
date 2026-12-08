import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  Modal,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { useAlert } from '../../context/AlertContext';
import { apiClient } from '../../api/client';
import { COLORS, FONTS, RADIUS, SHADOWS } from '../../theme/theme';

export default function LoginScreen({ navigation }: any) {
  const [identifier, setIdentifier] = useState('+233240000004');
  const [password, setPassword] = useState('Password123!');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const { login, isLoading } = useAuth();
  const { showAlert } = useAlert();

  // Forgot Password SMS OTP Modal State
  const [forgotVisible, setForgotVisible] = useState(false);
  const [resetStep, setResetStep] = useState<1 | 2>(1);
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [devOtpHint, setDevOtpHint] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [isResetting, setIsResetting] = useState(false);

  const handleRequestOtp = async () => {
    if (!resetIdentifier.trim()) {
      showAlert({
        type: 'warning',
        title: 'Account Required',
        message: 'Enter your registered phone number or email.',
      });
      return;
    }
    setIsResetting(true);
    try {
      const res = await apiClient.post('/auth/forgot-password', {
        identifier: resetIdentifier.trim(),
      });
      setDevOtpHint(res.data.devOtp || '');
      setResetStep(2);
    } catch (err: any) {
      showAlert({
        type: 'error',
        title: 'Could Not Send Code',
        message: err.response?.data?.message || 'Account not found.',
      });
    } finally {
      setIsResetting(false);
    }
  };

  const handleConfirmReset = async () => {
    if (!resetOtp.trim() || newPassword.trim().length < 6) {
      showAlert({
        type: 'warning',
        title: 'Incomplete Details',
        message: 'Enter the 6-digit SMS code and a new password (at least 6 characters).',
      });
      return;
    }
    setIsResetting(true);
    try {
      await apiClient.post('/auth/reset-password', {
        identifier: resetIdentifier.trim(),
        otp: resetOtp.trim(),
        newPassword: newPassword.trim(),
      });
      setForgotVisible(false);
      setIdentifier(resetIdentifier.trim());
      setPassword(newPassword.trim());
      setResetStep(1);
      setResetOtp('');
      setNewPassword('');
      setDevOtpHint('');
      showAlert({
        type: 'success',
        title: 'Password Reset',
        message: 'Your password has been updated. Tap Sign In to access your account.',
      });
    } catch (err: any) {
      showAlert({
        type: 'error',
        title: 'Reset Failed',
        message: err.response?.data?.message || 'Invalid or expired code.',
      });
    } finally {
      setIsResetting(false);
    }
  };

  const handleLogin = async () => {
    if (!identifier.trim() || !password.trim()) {
      setErrorMsg('Please enter both your phone/email and password.');
      return;
    }

    setErrorMsg('');
    const res = await login(identifier.trim(), password);
    if (!res.success) {
      setErrorMsg(res.message || 'Login failed.');
    }
  };

  const setDemoUser = (userIdentifier: string) => {
    setIdentifier(userIdentifier);
    setPassword('Password123!');
    setErrorMsg('');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Brand Header */}
          <View style={styles.brandHeader}>
            <View style={styles.logoMark}>
              <MaterialIcons name="medical-services" size={32} color={COLORS.white} />
            </View>
            <Text style={styles.appTitle}>TeleDoc Ghana</Text>
            <Text style={styles.appSubtitle}>
              Accredited Teleconsultations & Digital Healthcare
            </Text>
          </View>

          {/* Demo Fast Logins */}
          <View style={styles.demoCard}>
            <View style={styles.demoHeaderRow}>
              <MaterialIcons name="bolt" size={16} color={COLORS.primaryDark} />
              <Text style={styles.demoTitle}>Quick Demo Accounts</Text>
            </View>
            <View style={styles.demoButtonsRow}>
              {[
                { label: 'Patient (Kwame)', id: '+233240000004', icon: 'person' as const },
                { label: 'Dr. Mensah', id: 'dr.mensah@teledoc.gh', icon: 'verified-user' as const },
                { label: 'Dr. Boateng', id: 'dr.boateng@teledoc.gh', icon: 'hourglass-top' as const },
              ].map((demo) => {
                const isActive = identifier === demo.id;
                return (
                  <TouchableOpacity
                    key={demo.id}
                    style={[styles.demoChip, isActive && styles.demoChipActive]}
                    onPress={() => setDemoUser(demo.id)}
                    activeOpacity={0.8}
                  >
                    <MaterialIcons
                      name={demo.icon}
                      size={14}
                      color={isActive ? COLORS.white : COLORS.primaryDark}
                    />
                    <Text style={[styles.demoChipText, isActive && styles.demoChipTextActive]}>
                      {demo.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {errorMsg ? (
            <View style={styles.errorContainer}>
              <MaterialIcons name="error-outline" size={18} color={COLORS.danger} />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}

          {/* Sign In Card */}
          <View style={styles.formCard}>
            <Text style={styles.formHeading}>Sign in to your account</Text>

            <Text style={styles.label}>Phone Number or Email</Text>
            <View style={styles.inputWrapper}>
              <MaterialIcons name="alternate-email" size={18} color={COLORS.textSubtle} />
              <TextInput
                style={styles.input}
                placeholder="+233... or user@example.com"
                placeholderTextColor={COLORS.textSubtle}
                value={identifier}
                onChangeText={setIdentifier}
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            <View style={styles.passwordLabelRow}>
              <Text style={[styles.label, { marginBottom: 0 }]}>Password</Text>
              <TouchableOpacity
                onPress={() => {
                  setResetIdentifier(identifier);
                  setResetStep(1);
                  setDevOtpHint('');
                  setForgotVisible(true);
                }}
              >
                <Text style={styles.forgotLink}>Forgot password?</Text>
              </TouchableOpacity>
            </View>
            <View style={[styles.inputWrapper, { marginTop: 8 }]}>
              <MaterialIcons name="lock-outline" size={18} color={COLORS.textSubtle} />
              <TextInput
                style={styles.input}
                placeholder="Enter your password"
                placeholderTextColor={COLORS.textSubtle}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)} hitSlop={8}>
                <MaterialIcons
                  name={showPassword ? 'visibility-off' : 'visibility'}
                  size={18}
                  color={COLORS.textMuted}
                />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={[styles.loginBtn, isLoading && styles.btnDisabled]}
              onPress={handleLogin}
              disabled={isLoading}
              activeOpacity={0.85}
            >
              {isLoading ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <View style={styles.btnInner}>
                  <Text style={styles.loginBtnText}>Sign In</Text>
                  <MaterialIcons name="arrow-forward" size={18} color={COLORS.white} />
                </View>
              )}
            </TouchableOpacity>
          </View>

          {/* Registration Links */}
          <View style={styles.footerLinks}>
            <TouchableOpacity
              style={styles.registerLink}
              onPress={() => navigation.navigate('RegisterPatient')}
            >
              <Text style={styles.registerLinkText}>
                New patient? <Text style={styles.linkHighlight}>Create account (90 days free)</Text>
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.doctorRegisterCard}
              onPress={() => navigation.navigate('RegisterDoctor')}
              activeOpacity={0.8}
            >
              <View style={styles.doctorIconBox}>
                <MaterialIcons name="local-hospital" size={18} color={COLORS.info} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.doctorCardTitle}>Licensed Clinician?</Text>
                <Text style={styles.doctorCardSub}>Apply with your MDC credentials</Text>
              </View>
              <MaterialIcons name="chevron-right" size={20} color={COLORS.textSubtle} />
            </TouchableOpacity>
          </View>
        </ScrollView>

        {/* Forgot Password SMS OTP Modal */}
        <Modal visible={forgotVisible} animationType="slide" transparent>
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <View>
                  <Text style={styles.modalTitle}>Reset Password</Text>
                  <Text style={styles.modalSub}>
                    {resetStep === 1
                      ? 'Receive a 6-digit verification code via SMS'
                      : 'Enter your SMS code and choose a new password'}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setForgotVisible(false)}>
                  <MaterialIcons name="close" size={22} color={COLORS.textMuted} />
                </TouchableOpacity>
              </View>

              {resetStep === 1 ? (
                <>
                  <Text style={styles.label}>Phone Number or Email</Text>
                  <View style={styles.inputWrapper}>
                    <MaterialIcons name="phone-android" size={18} color={COLORS.textSubtle} />
                    <TextInput
                      style={styles.input}
                      placeholder="+233240000004"
                      placeholderTextColor={COLORS.textSubtle}
                      value={resetIdentifier}
                      onChangeText={setResetIdentifier}
                      autoCapitalize="none"
                    />
                  </View>

                  <TouchableOpacity
                    style={[styles.loginBtn, isResetting && styles.btnDisabled]}
                    onPress={handleRequestOtp}
                    disabled={isResetting}
                  >
                    {isResetting ? (
                      <ActivityIndicator color={COLORS.white} />
                    ) : (
                      <Text style={styles.loginBtnText}>Send SMS Verification Code</Text>
                    )}
                  </TouchableOpacity>
                </>
              ) : (
                <>
                  {devOtpHint ? (
                    <View style={styles.devOtpBox}>
                      <MaterialIcons name="sms" size={16} color={COLORS.primaryDark} />
                      <Text style={styles.devOtpText}>
                        Dev SMS Code: <Text style={{ fontFamily: FONTS.extraBold }}>{devOtpHint}</Text>
                      </Text>
                    </View>
                  ) : null}

                  <Text style={styles.label}>6-Digit Verification Code</Text>
                  <View style={styles.inputWrapper}>
                    <MaterialIcons name="pin" size={18} color={COLORS.textSubtle} />
                    <TextInput
                      style={styles.input}
                      placeholder="123456"
                      placeholderTextColor={COLORS.textSubtle}
                      value={resetOtp}
                      onChangeText={setResetOtp}
                      keyboardType="number-pad"
                      maxLength={6}
                    />
                  </View>

                  <Text style={styles.label}>New Password (min 6 chars)</Text>
                  <View style={styles.inputWrapper}>
                    <MaterialIcons name="lock-reset" size={18} color={COLORS.textSubtle} />
                    <TextInput
                      style={styles.input}
                      placeholder="Enter new password"
                      placeholderTextColor={COLORS.textSubtle}
                      value={newPassword}
                      onChangeText={setNewPassword}
                      secureTextEntry
                    />
                  </View>

                  <TouchableOpacity
                    style={[styles.loginBtn, isResetting && styles.btnDisabled]}
                    onPress={handleConfirmReset}
                    disabled={isResetting}
                  >
                    {isResetting ? (
                      <ActivityIndicator color={COLORS.white} />
                    ) : (
                      <Text style={styles.loginBtnText}>Update Password</Text>
                    )}
                  </TouchableOpacity>
                </>
              )}
            </View>
          </View>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 22,
    paddingVertical: 28,
    justifyContent: 'center',
    flexGrow: 1,
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: 24,
  },
  logoMark: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
    ...SHADOWS.elevated,
  },
  appTitle: {
    fontSize: 26,
    fontFamily: FONTS.extraBold,
    color: COLORS.text,
    letterSpacing: -0.6,
  },
  appSubtitle: {
    fontSize: 13,
    fontFamily: FONTS.medium,
    color: COLORS.textMuted,
    textAlign: 'center',
    marginTop: 4,
  },
  demoCard: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primaryLight,
    borderWidth: 1,
    borderRadius: RADIUS.lg,
    padding: 14,
    marginBottom: 18,
  },
  demoHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  demoTitle: {
    fontSize: 11,
    fontFamily: FONTS.bold,
    color: COLORS.primaryDark,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  demoButtonsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  demoChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.pill,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  demoChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  demoChipText: {
    fontSize: 12,
    fontFamily: FONTS.semiBold,
    color: COLORS.textSecondary,
  },
  demoChipTextActive: {
    color: COLORS.white,
  },
  errorContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerSoft,
    borderWidth: 1,
    borderColor: COLORS.dangerBorder,
    padding: 12,
    borderRadius: RADIUS.md,
    marginBottom: 16,
  },
  errorText: {
    flex: 1,
    color: COLORS.danger,
    fontSize: 13,
    fontFamily: FONTS.medium,
  },
  formCard: {
    backgroundColor: COLORS.surface,
    padding: 22,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.card,
  },
  formHeading: {
    fontSize: 18,
    fontFamily: FONTS.bold,
    color: COLORS.text,
    marginBottom: 18,
  },
  label: {
    fontSize: 12,
    fontFamily: FONTS.semiBold,
    color: COLORS.textSecondary,
    marginBottom: 8,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.bg,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    marginBottom: 16,
    height: 50,
  },
  input: {
    flex: 1,
    fontSize: 14,
    fontFamily: FONTS.medium,
    color: COLORS.text,
  },
  loginBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.md,
    height: 52,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 4,
    ...SHADOWS.card,
  },
  btnDisabled: {
    opacity: 0.65,
  },
  btnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  loginBtnText: {
    color: COLORS.white,
    fontSize: 15,
    fontFamily: FONTS.bold,
  },
  footerLinks: {
    marginTop: 22,
    gap: 14,
  },
  registerLink: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  registerLinkText: {
    fontSize: 13,
    fontFamily: FONTS.medium,
    color: COLORS.textMuted,
  },
  linkHighlight: {
    color: COLORS.primary,
    fontFamily: FONTS.bold,
  },
  doctorRegisterCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    padding: 14,
    ...SHADOWS.card,
  },
  doctorIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.infoSoft,
    justifyContent: 'center',
    alignItems: 'center',
  },
  doctorCardTitle: {
    fontSize: 13,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  doctorCardSub: {
    fontSize: 12,
    fontFamily: FONTS.regular,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  passwordLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  forgotLink: {
    fontSize: 12,
    fontFamily: FONTS.bold,
    color: COLORS.primary,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.52)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: 24,
    paddingBottom: 34,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 18,
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: FONTS.extraBold,
    color: COLORS.text,
  },
  modalSub: {
    fontSize: 12,
    fontFamily: FONTS.regular,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  devOtpBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryLight,
    padding: 12,
    borderRadius: RADIUS.md,
    marginBottom: 14,
  },
  devOtpText: {
    fontSize: 12,
    fontFamily: FONTS.medium,
    color: COLORS.primaryDark,
  },
});
