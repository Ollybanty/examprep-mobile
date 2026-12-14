import React, {
  useState,
  useEffect,
  useCallback,
  useContext,
  useRef,
  createContext,
} from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform, AppState, Modal, ActivityIndicator, Alert } from 'react-native';
import { DarkTheme, DefaultTheme, NavigationContainer, StackActions, createNavigationContainerRef } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { tokenStore } from './services/tokenStore';
import * as Network from 'expo-network';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ThemeProvider, useScreenTheme, useTheme } from './theme';
import BrandMark from './components/BrandMark';
import AppTour from './components/AppTour';
import SharedTabBar from './components/SharedTabBar';

import LoginScreen from './screens/LoginScreen';
import RegisterScreen from './screens/RegisterScreen';
import ForgotPasswordScreen from './screens/ForgotPasswordScreen';
import OnboardingScreen from './screens/OnboardingScreen';
import DashboardScreen from './screens/DashboardScreen';
import FocusScreen from './screens/FocusScreen';
import PracticeScreen from './screens/PracticeScreen';
import CBTScreen from './screens/CBTScreen';
import ReviewScreen from './screens/ReviewScreen';
import ResultScreen from './screens/ResultScreen';
import WeakTopicsScreen from './screens/WeakTopicsScreen';
import SettingsScreen from './screens/SettingsScreen';
import ClassJoinScreen from './screens/ClassJoinScreen';
import ClassScreen from './screens/ClassScreen';
import WelcomeScreen from './screens/WelcomeScreen';
import VerifiedScreen from './screens/VerifiedScreen';
import BookmarksScreen from './screens/BookmarksScreen';
import ProgressScreen from './screens/ProgressScreen';
import AnalyticsScreen from './screens/AnalyticsScreen';
import PremiumScreen from './screens/PremiumScreen';
import SyllabusScreen from './screens/SyllabusScreen';
import ErrorReportingScreen from './screens/ErrorReportingScreen';
import TeacherDashboardScreen from './screens/TeacherDashboardScreen';
import TeacherClassScreen from './screens/TeacherClassScreen';
import CreateAssignmentScreen from './screens/CreateAssignmentScreen';
import StudentPerformanceScreen from './screens/StudentPerformanceScreen';
import AdminDashboardScreen from './screens/AdminDashboardScreen';
import AdminListScreen from './screens/AdminListScreen';
import AdminAnalyticsScreen from './screens/AdminAnalyticsScreen';
import AdminProfileScreen from './screens/AdminProfileScreen';
import AdminQuestionScreen from './screens/AdminQuestionScreen';
import AdminSettingsScreen from './screens/AdminSettingsScreen';
import SimpleInfoScreen from './screens/SimpleInfoScreen';
import CreateClassScreen from './screens/CreateClassScreen';
import TeacherLoginScreen from './screens/TeacherLoginScreen';
import QuestionBankScreen from './screens/QuestionBankScreen';

import { authAPI, API_URL, pingHealth, setOnUnauthorized } from './services/api';
import { needsStudentOnboarding } from './services/authGate';
import { isApprovedTeacher } from './services/teacher';
import { confirmAction } from './services/ui';
import AppDialogHost from './components/AppDialog';

export const AuthContext = createContext();

const Stack = createStackNavigator();
// On web the stack otherwise lets each page grow and expects the browser page to scroll,
// which the Expo page template blocks. A float header keeps scrolling inside each screen.
const STACK_OPTIONS = Platform.OS === 'web' ? { headerShown: false, headerMode: 'float' } : { headerShown: false };

const IDLE_LIMIT_MS = 15 * 60 * 1000;
const IDLE_COUNTDOWN_MS = 60 * 1000;
const Tab = createBottomTabNavigator();
// lets the shared bottom menu, which sits outside the navigator, move between pages
const navigationRef = createNavigationContainerRef();

const TABS = [
  {
    name: 'Dashboard',
    label: 'Home',
    component: DashboardScreen,
    icon: 'home',
    iconActive: 'home',
  },
  {
    name: 'Practice',
    label: 'Practice',
    component: PracticeScreen,
    icon: 'bulb',
    iconActive: 'bulb',
  },
  {
    name: 'CBT',
    label: 'Mock & Study',
    component: CBTScreen,
    icon: 'stopwatch',
    iconActive: 'stopwatch',
  },
  {
    name: 'Review',
    label: 'Review',
    component: ReviewScreen,
    icon: 'clipboard-outline',
    iconActive: 'clipboard',
  },
  {
    name: 'Settings',
    label: 'Settings',
    component: SettingsScreen,
    icon: 'settings',
    iconActive: 'settings',
  },
];

// The bottom menu items for each role
function tabsFor(role) {
  return role === 'admin' ? [
    { name: 'AdminHome', label: 'Home', component: AdminDashboardScreen, icon: 'grid-outline', iconActive: 'grid' },
    { name: 'Analytics', label: 'Analytics', component: AdminAnalyticsScreen, icon: 'stats-chart-outline', iconActive: 'stats-chart' },
    { name: 'Settings', label: 'Settings', component: SettingsScreen, icon: 'settings-outline', iconActive: 'settings' },
  ] : role === 'teacher' ? [
    // session endpoints are student only
    { name: 'TeacherHome', label: 'Home', component: TeacherDashboardScreen, icon: 'school-outline', iconActive: 'school' },
    { name: 'Settings', label: 'Settings', component: SettingsScreen, icon: 'settings-outline', iconActive: 'settings' },
  ] : TABS;
}

// The tab screens. Their own bar is switched off: the shared bar in AppShell shows under every page.
function MainTabs() {
  const { user } = useContext(AuthContext);
  const tabs = tabsFor(user?.role);
  return (
    <Tab.Navigator
      tabBar={() => null}
      screenOptions={{ headerShown: false }}
    >
      {tabs.map((tab) => (
        <Tab.Screen key={tab.name} name={tab.name} component={tab.component} options={{ tabBarLabel: tab.label }} />
      ))}
    </Tab.Navigator>
  );
}

function NoInternetScreen({ onRetry, hint }) {
  const { colors, styles } = useScreenTheme(makeStyles);
  return (
    <View style={styles.noInternet}>
      <View style={styles.noInternetIcon}>
        <Ionicons name="cloud-offline-outline" size={34} color={colors.teal} />
      </View>
      <Text style={styles.noInternetTitle}>No internet</Text>
      <Text style={styles.noInternetCopy}>
        {hint
          ? `Connect to the internet to continue. ${hint}`
          : 'Connect to the internet to continue.'}
      </Text>
      <TouchableOpacity style={styles.retryButton} onPress={onRetry}>
        <Text style={styles.retryText}>Try again</Text>
      </TouchableOpacity>
    </View>
  );
}

function OfflineTabs({ onRetry }) {
  const { colors } = useScreenTheme(makeStyles);
  const offlineScreen = () => (props) => (
    <NoInternetScreen
      {...props}
      onRetry={onRetry}
      hint="Settings and your focus list still work here."
    />
  );
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.line,
          height: 68,
          paddingBottom: 8,
          paddingTop: 8,
        },
        tabBarLabelStyle: { fontSize: 10, fontWeight: '600', letterSpacing: 0.2, marginTop: 2 },
        tabBarItemStyle: { justifyContent: 'center' },
      }}
    >
      {TABS.map((tab) => (
        <Tab.Screen
          key={tab.name}
          name={tab.name}
          component={tab.name === 'Settings' ? SettingsScreen : offlineScreen()}
          options={{
            tabBarLabel: tab.label,
            tabBarIcon: ({ color, size, focused }) => (
              <Ionicons name={focused ? tab.iconActive : tab.icon} size={size || 21} color={color} />
            ),
          }}
        />
      ))}
    </Tab.Navigator>
  );
}

function OfflineShell({ onRetry }) {
  const blockedScreen = () => () => (
    <NoInternetScreen
      onRetry={onRetry}
      hint="Settings and your focus list still work here."
    />
  );
  return (
    <Stack.Navigator screenOptions={STACK_OPTIONS}>
      <Stack.Screen name="OfflineTabs">
        {() => <OfflineTabs onRetry={onRetry} />}
      </Stack.Screen>
      <Stack.Screen name="Focus" component={FocusScreen} />
      <Stack.Screen name="Review">{blockedScreen()}</Stack.Screen>
      <Stack.Screen name="ClassJoin">{blockedScreen()}</Stack.Screen>
    </Stack.Navigator>
  );
}

function AppShell() {
  const { colors, styles } = useScreenTheme(makeStyles);
  const { isDark } = useTheme();
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [serverReady, setServerReady] = useState(false);
  const [slowConnect, setSlowConnect] = useState(false);
  const [gateFailed, setGateFailed] = useState(false);
  const [gateAttempt, setGateAttempt] = useState(0);
  const [isOffline, setIsOffline] = useState(false);
  const [flash, setFlash] = useState('');
  const [sessionActive, setSessionActive] = useState(false);
  // Like the web: warn after 15 idle minutes, log out 1 minute later
  const lastActivityRef = useRef(Date.now());
  const idleOpenRef = useRef(false);
  // which page is showing, for the shared bottom menu. Pages opened over a tab keep that tab lit.
  const [navRoute, setNavRoute] = useState({ top: null, tab: null });
  const [tabBarBox, setTabBarBox] = useState(null);
  const lastTabRef = useRef(null);
  const onNavChange = useCallback(() => {
    const state = navigationRef.isReady() ? navigationRef.getRootState() : null;
    if (!state) return;
    const top = state.routes[state.index];
    if (top.name === 'Main') {
      const inner = top.state;
      lastTabRef.current = inner?.routes ? inner.routes[inner.index ?? 0].name : null;
    }
    setNavRoute({ top: top.name, tab: lastTabRef.current });
  }, []);
  const [idleSecondsLeft, setIdleSecondsLeft] = useState(null);

  const markActivity = useCallback(() => {
    // once the box is open, only its buttons count
    if (idleOpenRef.current) return;
    lastActivityRef.current = Date.now();
  }, []);

  const closeIdleBox = useCallback(() => {
    idleOpenRef.current = false;
    setIdleSecondsLeft(null);
  }, []);

  const stayLoggedIn = useCallback(() => {
    closeIdleBox();
    lastActivityRef.current = Date.now();
  }, [closeIdleBox]);

  const logoutRef = useRef(() => {});
  useEffect(() => { logoutRef.current = logout; });

  // Any call that comes back 401 means the login expired or was revoked, so log out once and say why
  const endingRef = useRef(false);
  useEffect(() => {
    setOnUnauthorized(async () => {
      if (endingRef.current || !(await tokenStore.get())) return;
      endingRef.current = true;
      try { await logoutRef.current(); } finally { endingRef.current = false; }
      Alert.alert('Session ended', 'Please log in again.');
    });
    return () => setOnUnauthorized(null);
  }, []);
  useEffect(() => {
    if (!token) return undefined;
    lastActivityRef.current = Date.now();
    const check = () => {
      const idleFor = Date.now() - lastActivityRef.current;
      if (idleFor >= IDLE_LIMIT_MS + IDLE_COUNTDOWN_MS) {
        logoutRef.current();
      } else if (idleFor >= IDLE_LIMIT_MS) {
        idleOpenRef.current = true;
        setIdleSecondsLeft(Math.ceil((IDLE_LIMIT_MS + IDLE_COUNTDOWN_MS - idleFor) / 1000));
      }
    };
    const interval = setInterval(check, 1000);
    // timers pause in the background, so check as soon as the app is back
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => { clearInterval(interval); sub?.remove?.(); };
  }, [token]);

  // Navigation chrome follows the same palette as the screens.
  const baseTheme = isDark ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...baseTheme,
    colors: {
      ...baseTheme.colors,
      primary: colors.teal,
      background: colors.ink,
      card: colors.surface,
      text: colors.text,
      border: colors.line,
      notification: colors.amber,
    },
  };

  const checkNetwork = useCallback(async () => {
    try {
      const state = await Network.getNetworkStateAsync();
      setIsOffline(state.isConnected === false);
    } catch (_) {
      // Probe failed but the radio may still work; let real API calls decide.
      setIsOffline(false);
    }
  }, []);

  useEffect(() => {
    // Handshake gate: wake the sleeping backend and hold a connecting screen
    // until it answers, so no screen sits on a dead-feeling spinner.
    let active = true;
    const startedAt = Date.now();
    setSlowConnect(false);
    const slowTimer = setTimeout(() => { if (active) setSlowConnect(true); }, 10000);
    (async () => {
      while (active) {
        const res = await pingHealth();
        if (!active) return;
        const status = res?.data?.data?.status || res?.data?.status;
        if (status === 'ok') { setServerReady(true); return; }
        if (Date.now() - startedAt > 75000) { setGateFailed(true); return; }
        await new Promise((r) => setTimeout(r, 3000));
      }
    })();
    return () => { active = false; clearTimeout(slowTimer); };
  }, [gateAttempt]);

  useEffect(() => {
    let active = true;
    checkNetwork();
    const subscription = Network.addNetworkStateListener?.((state) => {
      if (active) {
        setIsOffline(state.isConnected === false);
      }
    });
    const interval = setInterval(checkNetwork, 10000);
    return () => {
      active = false;
      subscription?.remove?.();
      clearInterval(interval);
    };
  }, [checkNetwork]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const savedToken = await tokenStore.get();
        if (savedToken && active) {
          setToken(savedToken);
          const res = await authAPI.getMe();
          if (active) setUser(res?.data?.data?.user || null);
        }
      } catch (_) {
        await tokenStore.remove().catch(() => {});
        if (active) {
          setToken(null);
          setUser(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = async (newToken, newUser) => {
    await tokenStore.set(newToken);
    setToken(newToken);
    setUser(newUser);
    // Auth responses can carry an older user shape. /users/me decides both
    // verification and setup state, so refresh before opening the app shell.
    try {
      const res = await authAPI.getMe();
      const fresh = res?.data?.data?.user;
      if (fresh) setUser(fresh);
    } catch (_) {
      // Keep the verified response user; the gate also checks profile fields.
    }
  };

  const logout = async () => {
    const savedToken = await tokenStore.get();
    await tokenStore.remove();
    setToken(null);
    setUser(null);
    setFlash('');
    closeIdleBox();
    // revoke it on the server too, without waiting
    if (savedToken) authAPI.logout(savedToken).catch(() => {});
  };

  const confirmLogout = () =>
    confirmAction({
      title: 'Log out?',
      message: 'You will need to log in again to continue studying.',
      confirmText: 'Log out',
      destructive: true,
      onConfirm: logout,
    });

  const refreshUser = async () => {
    try {
      const res = await authAPI.getMe();
      const fresh = res?.data?.data?.user;
      if (fresh) setUser(fresh);
      return fresh;
    } catch (_) {
      return null;
    }
  };

  if (loading) {
    return (
      <View style={styles.loading}>
        <BrandMark size={104} />
        <Text style={styles.loadingTitle}>ExamPrep NG</Text>
        <Text style={styles.loadingHint}>Getting your exams ready…</Text>
        <StatusBar style={isDark ? 'light' : 'dark'} backgroundColor={colors.ink} />
      </View>
    );
  }

  if (!serverReady && !isOffline) {
    return (
      <View style={styles.gate}>
        <BrandMark width={250} height={62} style={{ marginBottom: 36 }} />
        <ActivityIndicator size="large" color={colors.brand} />
        <Text style={styles.gateTitle}>{gateFailed ? "Couldn't connect to the server" : 'Connecting to ExamPrep NG'}</Text>
        <Text style={styles.gateText}>
          {gateFailed
            ? 'The exam server did not answer. Check your connection, then try again — the first load after a long idle can take up to a minute.'
            : slowConnect
              ? 'Still connecting — the server is waking up. This can take up to a minute the first time.'
              : 'Waking the exam server. This can take a few seconds.'}
        </Text>
        {gateFailed ? (
          <>
            <TouchableOpacity style={styles.gateRetry} onPress={() => { setGateFailed(false); setGateAttempt((a) => a + 1); }}>
              <Text style={styles.gateRetryText}>Try again</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setServerReady(true)} style={{ marginTop: 14, paddingVertical: 8 }}>
              <Text style={styles.gateContinue}>Continue anyway</Text>
            </TouchableOpacity>
          </>
        ) : null}
        <StatusBar style={isDark ? 'light' : 'dark'} backgroundColor={colors.surface} />
      </View>
    );
  }

  const authValue = {
    login,
    logout,
    confirmLogout,
    token,
    user,
    setUser,
    refreshUser,
    showFlash: setFlash,
    sessionActive,
    setSessionActive,
    API_URL,
  };

  if (!user) {
    return (
      <AuthContext.Provider value={authValue}>
        <NavigationContainer theme={navTheme}>
          {isOffline ? (
            <NoInternetScreen onRetry={checkNetwork} />
          ) : (
            <Stack.Navigator screenOptions={STACK_OPTIONS}>
              <Stack.Screen name="Welcome" component={WelcomeScreen} />
              <Stack.Screen name="Login" component={LoginScreen} />
              <Stack.Screen name="Register" component={RegisterScreen} />
              <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
              <Stack.Screen name="Verified" component={VerifiedScreen} />
              <Stack.Screen name="TeacherLogin" component={TeacherLoginScreen} />
            </Stack.Navigator>
          )}
        </NavigationContainer>
        <StatusBar style={isDark ? 'light' : 'dark'} backgroundColor={colors.ink} />
      </AuthContext.Provider>
    );
  }

  // A student who verified their account but quit before finishing the setup
  // form lands back on that form instead of an empty dashboard.
  const needsOnboarding = needsStudentOnboarding(user);

  // The shared bottom menu shows on every page, except during a student's practice or mock
  // with Focus Mode on, and before setup is done
  const tabs = tabsFor(user?.role);
  const activeTab = tabs.some((tab) => tab.name === navRoute.tab) ? navRoute.tab : tabs[0].name;
  const focusHidesBar = Boolean(user?.focus_mode_enabled && sessionActive);
  const showTabBar = !focusHidesBar && !needsOnboarding && navRoute.top !== null && !['Onboarding', 'Verified'].includes(navRoute.top);
  // pending teachers only see the waiting card, so their tour waits for approval
  const tourReady = showTabBar && navRoute.top === 'Main' && (user?.role !== 'teacher' || isApprovedTeacher(user));
  const goToTab = (name) => {
    if (!navigationRef.isReady()) return;
    // close any pages open on top, then switch tab
    if (navigationRef.getRootState().routes.some((r) => r.name === 'Main')) navigationRef.dispatch(StackActions.popTo('Main'));
    navigationRef.navigate('Main', { screen: name });
  };

  // only the two buttons close it, not the back button
  const idleBox = (
    <Modal visible={idleSecondsLeft !== null} transparent animationType="fade" onRequestClose={() => {}}>
      <View style={styles.idleBackdrop}>
        <View style={styles.idleBox} accessibilityRole="alert">
          <Text style={styles.idleTitle}>Are you still there?</Text>
          <Text style={styles.idleText}>You have been inactive for 15 minutes. For your security you will be logged out in</Text>
          <Text style={styles.idleCount} testID="idle-count">{idleSecondsLeft}</Text>
          <Text style={styles.idleText}>seconds</Text>
          <View style={styles.idleActions}>
            <TouchableOpacity style={styles.idleLogout} onPress={logout} testID="idle-logout">
              <Text style={styles.idleLogoutText}>Log out now</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.idleStay} onPress={stayLoggedIn} testID="idle-stay">
              <Text style={styles.idleStayText}>I'm still here</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );

  if (isOffline) {
    return (
      <AuthContext.Provider value={authValue}>
        <View style={styles.root} onTouchStart={markActivity}>
          {idleBox}
          <NavigationContainer theme={navTheme}>
            <OfflineShell onRetry={checkNetwork} />
          </NavigationContainer>
          <StatusBar style={isDark ? 'light' : 'dark'} backgroundColor={colors.ink} />
        </View>
      </AuthContext.Provider>
    );
  }

  return (
    <AuthContext.Provider value={authValue}>
      <View style={styles.root} onTouchStart={markActivity} onStartShouldSetResponderCapture={() => { markActivity(); return false; }}>
          {flash ? (
            <View style={styles.flash}>
              <Text style={styles.flashText}>{flash}</Text>
              <TouchableOpacity
                onPress={() => setFlash('')}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Ionicons name="close" size={18} color={colors.teal} />
              </TouchableOpacity>
            </View>
          ) : null}
          <View style={styles.navigatorHost}>
            <NavigationContainer ref={navigationRef} theme={navTheme} onReady={onNavChange} onStateChange={onNavChange}>
              <Stack.Navigator
                initialRouteName={needsOnboarding ? 'Onboarding' : 'Main'}
                screenOptions={STACK_OPTIONS}
              >
                <Stack.Screen name="Main" component={MainTabs} />
                <Stack.Screen name="Onboarding" component={OnboardingScreen} />
                <Stack.Screen name="Verified" component={VerifiedScreen} />
                <Stack.Screen name="Focus" component={FocusScreen} />
                <Stack.Screen name="Practice" component={PracticeScreen} />
                <Stack.Screen name="CBT" component={CBTScreen} />
                <Stack.Screen name="Review" component={ReviewScreen} />
                <Stack.Screen name="WeakTopics" component={WeakTopicsScreen} />
                <Stack.Screen name="Result" component={ResultScreen} />
                <Stack.Screen name="ClassJoin" component={ClassJoinScreen} />
                <Stack.Screen name="Class" component={ClassScreen} />
                <Stack.Screen name="Bookmarks" component={BookmarksScreen} />
                <Stack.Screen name="QuestionBank" component={QuestionBankScreen} />
                <Stack.Screen name="Progress" component={ProgressScreen} />
                <Stack.Screen name="Analytics" component={AnalyticsScreen} />
                <Stack.Screen name="Premium" component={PremiumScreen} />
                <Stack.Screen name="Syllabus" component={SyllabusScreen} />
                <Stack.Screen name="ErrorReport" component={ErrorReportingScreen} />
                <Stack.Screen name="TeacherHome" component={TeacherDashboardScreen} />
                <Stack.Screen name="TeacherClass" component={TeacherClassScreen} />
                <Stack.Screen name="CreateAssignment" component={CreateAssignmentScreen} />
                <Stack.Screen name="CreateClass" component={CreateClassScreen} />
                <Stack.Screen name="StudentPerformance" component={StudentPerformanceScreen} />
                <Stack.Screen name="AdminHome" component={AdminDashboardScreen} />
                <Stack.Screen name="ManageStudents" component={AdminListScreen} initialParams={{ title: 'Manage Students', subtitle: 'View and manage student accounts.', type: 'students' }} />
                <Stack.Screen name="TeachersAdmin" component={AdminListScreen} initialParams={{ title: 'Teachers', subtitle: 'Review and manage teacher accounts.', type: 'teachers' }} />
                <Stack.Screen name="AdminAnalytics" component={AdminAnalyticsScreen} />
                <Stack.Screen name="ExamManagement" component={AdminListScreen} initialParams={{ title: 'Exam Management', subtitle: 'Manage exams, subjects, and questions.', type: 'questions' }} />
                <Stack.Screen name="PaymentManagement" component={AdminListScreen} initialParams={{ title: 'Payment Management', subtitle: 'Free and Pro plans. Admins upgrade accounts here.', type: 'payments' }} />
                <Stack.Screen name="ActivityLog" component={AdminListScreen} initialParams={{ title: 'Activity Log', subtitle: 'Recently closed error reports.', type: 'activity' }} />
                <Stack.Screen name="ReportsAdmin" component={AdminListScreen} initialParams={{ title: 'Reports', subtitle: 'Review and close student error reports.', type: 'reports' }} />
                <Stack.Screen name="AdminSettings" component={AdminSettingsScreen} />
                <Stack.Screen name="AdminQuestion" component={AdminQuestionScreen} />
                <Stack.Screen name="AdminProfile" component={AdminProfileScreen} />
              </Stack.Navigator>
            </NavigationContainer>
          </View>
          {showTabBar ? (
            <SharedTabBar tabs={tabs} activeTab={activeTab} onSelect={goToTab} onLayout={(e) => setTabBarBox(e.nativeEvent.layout)} />
          ) : null}
          <AppTour user={user} setUser={setUser} tabNames={tabs.map((tab) => tab.name)} bar={tabBarBox} enabled={tourReady && !!tabBarBox} />
          <StatusBar style={isDark ? 'light' : 'dark'} backgroundColor={colors.ink} />
          {idleBox}
      </View>
    </AuthContext.Provider>
  );
}

const makeStyles = (colors) => StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.ink,
    gap: 12,
  },
  loadingTitle: { color: colors.teal, fontSize: 18, fontWeight: '700', letterSpacing: 0.3 },
  loadingHint: { color: colors.muted, fontSize: 13 },
  gate: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, paddingHorizontal: 32 },
  gateTitle: { color: colors.primaryDark, fontSize: 22, lineHeight: 28, fontWeight: '700', textAlign: 'center', marginTop: 28 },
  gateText: { color: colors.muted, fontSize: 14, lineHeight: 22, textAlign: 'center', marginTop: 10, maxWidth: 320 },
  gateRetry: { backgroundColor: colors.brand, borderRadius: 12, paddingHorizontal: 28, paddingVertical: 13, marginTop: 24 },
  gateRetryText: { color: colors.white, fontSize: 15, fontWeight: '700' },
  gateContinue: { color: colors.brand, fontSize: 14, fontWeight: '600' },
  root: { flex: 1, backgroundColor: colors.ink },
  navigatorHost: { flex: 1 },
  flash: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceAlt,
    borderBottomWidth: 1,
    borderBottomColor: colors.teal,
    paddingHorizontal: 16,
    paddingTop: Platform.OS === 'ios' ? 44 : 12,
    paddingBottom: 12,
  },
  flashText: { flex: 1, color: colors.mint, fontSize: 13, lineHeight: 18, marginRight: 12 },
  flashClose: { color: colors.teal, fontSize: 16, fontWeight: 'bold' },
  noInternet: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.ink,
    padding: 32,
  },
  noInternetIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.tealSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  noInternetTitle: { color: colors.text, fontSize: 20, fontWeight: '800', marginBottom: 8 },
  noInternetCopy: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    maxWidth: 320,
  },
  retryButton: {
    backgroundColor: colors.teal,
    borderRadius: 12,
    paddingHorizontal: 24,
    paddingVertical: 12,
    marginTop: 24,
  },
  retryText: { color: colors.ink, fontSize: 14, fontWeight: '800' },
  idleBackdrop: { flex: 1, backgroundColor: 'rgba(3, 21, 75, 0.55)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  idleBox: { width: '100%', maxWidth: 360, backgroundColor: colors.surface, borderRadius: 20, padding: 24, alignItems: 'center' },
  idleTitle: { color: colors.primaryDark, fontSize: 20, fontWeight: '800', marginBottom: 8 },
  idleText: { color: colors.muted, fontSize: 14, lineHeight: 20, textAlign: 'center' },
  idleCount: { color: colors.brand, fontSize: 44, fontWeight: '800', marginVertical: 6 },
  idleActions: { flexDirection: 'row', gap: 10, marginTop: 20, alignSelf: 'stretch' },
  idleLogout: { flex: 1, borderRadius: 12, borderWidth: 1, borderColor: colors.line, paddingVertical: 12, alignItems: 'center' },
  idleLogoutText: { color: colors.textBody, fontSize: 14, fontWeight: '700' },
  idleStay: { flex: 1, borderRadius: 12, backgroundColor: colors.brand, paddingVertical: 12, alignItems: 'center' },
  idleStayText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});

// Android draws the app behind its own back, home and recent buttons, so we keep
// clear of them here once for every screen (the iPhone home bar too on the web build)
function BottomSafeArea({ children }) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  return <View style={{ flex: 1, paddingBottom: insets.bottom, backgroundColor: colors.surface }}>{children}</View>;
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <BottomSafeArea>
          <AppShell />
        </BottomSafeArea>
        <AppDialogHost />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
