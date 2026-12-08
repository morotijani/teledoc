import React, { createContext, useContext, useState, useEffect } from 'react';
import * as SecureStore from 'expo-secure-store';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { apiClient, setApiAuthToken, API_URL } from '../api/client';

const TOKEN_STORAGE_KEY = 'teledoc_ghana_jwt_token';

export type UserRole = 'PATIENT' | 'DOCTOR' | 'ADMIN';

export interface User {
  id: string;
  role: UserRole;
  fullName: string;
  phoneNumber: string;
  email: string | null;
  avatarUrl?: string | null;
}

export interface PatientProfile {
  dateOfBirth?: string | null;
  gender?: string | null;
  bloodGroup?: string | null;
  allergies?: string | null;
  chronicConditions?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
}

export interface SubscriptionStatus {
  status: 'TRIAL' | 'ACTIVE' | 'EXPIRED' | 'GRACE_PERIOD';
  trialEndsAt: string;
  trialDaysRemaining: number;
  isAccessAllowed: boolean;
}

export interface DoctorVerification {
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
  rejectionReason?: string | null;
  specialty: string;
  licenseNumber: string;
  hospitalAffiliation?: string | null;
  yearsOfExperience?: number;
  bio?: string | null;
  consultationFee?: number | string;
}

interface AuthContextType {
  token: string | null;
  user: User | null;
  patientProfile: PatientProfile | null;
  subscription: SubscriptionStatus | null;
  doctorVerification: DoctorVerification | null;
  isLoading: boolean;
  login: (identifier: string, password: string) => Promise<{ success: boolean; message?: string }>;
  registerPatient: (data: any) => Promise<{ success: boolean; message?: string }>;
  registerDoctor: (data: any) => Promise<{ success: boolean; message?: string }>;
  logout: () => void;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

async function saveTokenSecurely(token: string) {
  try {
    if (Platform.OS === 'web') {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      await SecureStore.setItemAsync(TOKEN_STORAGE_KEY, token);
    }
  } catch (err) {
    console.warn('[Auth] Could not persist token:', err);
  }
}

async function loadTokenSecurely(): Promise<string | null> {
  try {
    if (Platform.OS === 'web') {
      return localStorage.getItem(TOKEN_STORAGE_KEY);
    }
    return await SecureStore.getItemAsync(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

async function clearTokenSecurely() {
  try {
    if (Platform.OS === 'web') {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    } else {
      await SecureStore.deleteItemAsync(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore
  }
}

async function registerDevicePushToken() {
  if (Platform.OS === 'web') return;
  try {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') return;

    const tokenObj = await Notifications.getExpoPushTokenAsync();
    if (tokenObj?.data) {
      await apiClient.put('/auth/push-token', { pushToken: tokenObj.data });
    }
  } catch {
    // Simulator or Expo Go without projectId — fail silently
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [patientProfile, setPatientProfile] = useState<PatientProfile | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionStatus | null>(null);
  const [doctorVerification, setDoctorVerification] = useState<DoctorVerification | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    restorePersistedSession();
  }, []);

  const restorePersistedSession = async () => {
    try {
      const storedToken = await loadTokenSecurely();
      if (!storedToken) {
        setIsLoading(false);
        return;
      }

      setApiAuthToken(storedToken);
      const res = await apiClient.get('/auth/me');
      setToken(storedToken);
      setUser(res.data.user);
      if (res.data.subscription) setSubscription(res.data.subscription);
      if (res.data.doctorVerification) setDoctorVerification(res.data.doctorVerification);
      if (res.data.patientProfile !== undefined) setPatientProfile(res.data.patientProfile);
      registerDevicePushToken();
    } catch {
      await clearTokenSecurely();
      setApiAuthToken(null);
      setToken(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleAuthSuccess = async (data: any) => {
    setToken(data.token);
    setUser(data.user);
    setApiAuthToken(data.token);
    if (data.subscription) setSubscription(data.subscription);
    if (data.doctorVerification) setDoctorVerification(data.doctorVerification);
    if (data.patientProfile !== undefined) setPatientProfile(data.patientProfile);
    await saveTokenSecurely(data.token);
    registerDevicePushToken();
  };

  const login = async (identifier: string, password: string) => {
    setIsLoading(true);
    try {
      const res = await apiClient.post('/auth/login', { identifier, password });
      await handleAuthSuccess(res.data);
      return { success: true };
    } catch (err: any) {
      const errorMsg =
        err.response?.data?.message ||
        (err.code === 'ECONNABORTED'
          ? `Connection timed out connecting to ${API_URL}`
          : err.message?.includes('Network Error')
          ? `Network error: Cannot reach server at ${API_URL}. Ensure your phone and PC are on the same Wi-Fi.`
          : `Login failed: ${err.message || 'Please check credentials'}`);
      return {
        success: false,
        message: errorMsg,
      };
    } finally {
      setIsLoading(false);
    }
  };

  const registerPatient = async (patientData: any) => {
    setIsLoading(true);
    try {
      const res = await apiClient.post('/auth/register-patient', patientData);
      await handleAuthSuccess(res.data);
      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        message: err.response?.data?.message || 'Patient registration failed.',
      };
    } finally {
      setIsLoading(false);
    }
  };

  const registerDoctor = async (doctorData: any) => {
    setIsLoading(true);
    try {
      const res = await apiClient.post('/auth/register-doctor', doctorData);
      await handleAuthSuccess(res.data);
      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        message: err.response?.data?.message || 'Doctor registration failed.',
      };
    } finally {
      setIsLoading(false);
    }
  };

  const refreshProfile = async () => {
    if (!token) return;
    try {
      const res = await apiClient.get('/auth/me');
      setUser(res.data.user);
      if (res.data.subscription) setSubscription(res.data.subscription);
      if (res.data.doctorVerification) setDoctorVerification(res.data.doctorVerification);
      if (res.data.patientProfile !== undefined) setPatientProfile(res.data.patientProfile);
    } catch (err) {
      console.error('Failed to refresh user profile:', err);
    }
  };

  const logout = () => {
    clearTokenSecurely();
    setToken(null);
    setUser(null);
    setPatientProfile(null);
    setSubscription(null);
    setDoctorVerification(null);
    setApiAuthToken(null);
  };

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        patientProfile,
        subscription,
        doctorVerification,
        isLoading,
        login,
        registerPatient,
        registerDoctor,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
