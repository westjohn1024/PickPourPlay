import React, { useState, useEffect } from 'react';
import { 
  Wine, MapPin, Camera, Globe, ExternalLink, Loader2, Plus, 
  Store, LogOut, AlertCircle, Mail, Lock, UserCircle, Briefcase, 
  ChevronLeft, X, Settings, Database, RefreshCcw, Sparkles, Send,
  Clock, Info, ChevronRight
} from 'lucide-react';

// Firebase SDKs
import { initializeApp, getApps, getApp } from "firebase/app";
import { 
  getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  onAuthStateChanged, signOut, signInAnonymously, signInWithCustomToken
} from "firebase/auth";
import { 
  getFirestore, collection, addDoc, onSnapshot, serverTimestamp,
  doc, setDoc, query, limit, updateDoc
} from "firebase/firestore";

const DEFAULT_IMG = "https://images.unsplash.com/photo-1504275107627-0c2ba7a43dba?q=80&w=1000&auto=format&fit=crop";
const APP_ID_BASE = typeof __app_id !== 'undefined' ? __app_id : 'ppp-test-v1';

// --- SAFE CONFIGURATION LOADER ---
const isLocal = !!import.meta.env.VITE_FIREBASE_API_KEY;

const getFirebaseConfig = () => {
  if (isLocal) {
    return {
      apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
      authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: import.meta.env.VITE_FIREBASE_APP_ID,
    };
  }
  try {
    return JSON.parse(typeof __firebase_config !== 'undefined' ? __firebase_config : '{}');
  } catch (e) {
    return {};
  }
};

const firebaseConfig = getFirebaseConfig();

export default function App() {
  // --- STATE ---
  const [services, setServices] = useState({ auth: null, db: null, app: null });
  const [user, setUser] = useState(null);
  const [userData, setUserData] = useState(null);
  const [view, setView] = useState('loading'); // loading, error, auth, feed, manager, detail-ID
  const [businesses, setBusinesses] = useState([]);
  const [updates, setUpdates] = useState([]);
  const [myBusiness, setMyBusiness] = useState(null);
  const [errorMsg, setErrorMsg] = useState(null);

  // --- 1. INITIALIZATION ---
  useEffect(() => {
    const init = async () => {
      if (!firebaseConfig.apiKey) {
        setErrorMsg("Firebase configuration is missing.");
        setView('error');
        return;
      }

      try {
        const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
        const auth = getAuth(app);
        const db = getFirestore(app);
        setServices({ app, auth, db });

        // Authenticate before anything else (Rule 3)
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else if (!auth.currentUser) {
          await signInAnonymously(auth);
        }

        const unsubscribeAuth = onAuthStateChanged(auth, (u) => {
          setUser(u);
          if (!u) setView('auth');
        });

        return () => unsubscribeAuth();
      } catch (err) {
        setErrorMsg(err.message);
        setView('error');
      }
    };
    init();
  }, []);

  // --- 2. DATA SUBSCRIPTIONS (Guarded by User) ---
  useEffect(() => {
    if (!user || !services.db) return;

    const { db } = services;
    
    const handleError = (err) => {
        console.error("Firestore Error:", err);
        // Only show error if it's a permission issue
        if (err.code === 'permission-denied') {
            setErrorMsg("Permission Denied: Ensure your Firestore rules allow access to /artifacts/" + APP_ID_BASE);
            setView('error');
        }
    };

    // Public Businesses
    const unsubBiz = onSnapshot(
      collection(db, 'artifacts', APP_ID_BASE, 'public', 'data', 'businesses'), 
      (snap) => {
        const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        setBusinesses(list);
        setMyBusiness(list.find(b => b.ownerId === user.uid));
      }, 
      handleError
    );

    // Public Updates
    const unsubUpdates = onSnapshot(
      collection(db, 'artifacts', APP_ID_BASE, 'public', 'data', 'updates'), 
      (snap) => {
        const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        setUpdates(list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0)));
      }, 
      handleError
    );

    // User Profile & Routing
    const unsubProfile = onSnapshot(
      doc(db, 'artifacts', APP_ID_BASE, 'users', user.uid, 'profile', 'info'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setUserData(data);
          // Redirect to appropriate view on login
          if (view === 'auth' || view === 'loading') {
            setView(data.role === 'business' ? 'manager' : 'feed');
          }
        } else if (view === 'auth' || view === 'loading') {
          setView('feed'); // Default for new anonymous users
        }
      },
      handleError
    );

    return () => { unsubBiz(); unsubUpdates(); unsubProfile(); };
  }, [user, services.db]);

  // --- RENDERING LOGIC ---
  if (view === 'loading') {
    return (
      <div className="h-screen flex items-center justify-center bg-emerald-950 text-white">
        <div className="text-center space-y-4">
            <Loader2 className="w-10 h-10 animate-spin mx-auto text-emerald-400" />
            <p className="text-[10px] font-black uppercase tracking-[0.3em]">Connecting to Cellar...</p>
        </div>
      </div>
    );
  }

  if (view === 'error') {
    return (
      <div className="h-screen flex flex-col items-center justify-center bg-white p-10 text-center">
        <AlertCircle className="w-16 h-16 text-red-500 mb-6" />
        <h2 className="text-2xl font-black uppercase italic tracking-tighter">System Error</h2>
        <p className="text-sm text-gray-500 mt-2 max-w-xs">{errorMsg}</p>
        <button onClick={() => window.location.reload()} className="mt-8 px-8 py-4 bg-emerald-900 text-white rounded-2xl font-black uppercase tracking-widest text-xs">Reboot System</button>
      </div>
    );
  }

  if (view === 'auth' && !user) {
    return <AuthScreen services={services} onComplete={() => setView('loading')} />;
  }

  return (
    <div className="max-w-md mx-auto min-h-screen bg-gray-50 shadow-2xl relative flex flex-col font-sans overflow-hidden">
      {/* HEADER */}
      <header className="px-6 py-6 flex justify-between items-center border-b border-gray-100 bg-white/80 backdrop-blur-md sticky top-0 z-40">
        <div className="flex items-center space-x-2 cursor-pointer" onClick={() => setView('feed')}>
          <Wine className="w-6 h-6 text-emerald-800" />
          <span className="font-black italic text-xl tracking-tighter uppercase text-emerald-900">PickPourPlay</span>
        </div>
        <div className="flex items-center space-x-2">
            {userData?.role === 'business' && (
                <button onClick={() => setView('manager')} className={`p-2.5 rounded-xl transition ${view === 'manager' ? 'bg-emerald-100 text-emerald-800' : 'text-gray-400 hover:text-emerald-600'}`}>
                    <Store className="w-5 h-5"/>
                </button>
            )}
            <button onClick={() => signOut(services.auth)} className="p-2.5 text-gray-300 hover:text-red-500 transition">
                <LogOut className="w-5 h-5"/>
            </button>
        </div>
      </header>

      {/* MAIN VIEWPORT */}
      <main className="flex-1 overflow-y-auto pb-24 bg-white">
        {view === 'feed' && <Feed businesses={businesses} updates={updates} onView={(id) => setView('detail-' + id)} />}
        
        {view === 'manager' && (
            <ManagerDashboard 
                business={myBusiness} 
                updates={updates.filter(u => u.businessId === myBusiness?.id)} 
                services={services} 
                user={user} 
            />
        )}

        {view.startsWith('detail-') && (
            <BusinessDetail 
                business={businesses.find(b => 'detail-' + b.id === view)} 
                updates={updates.filter(u => 'detail-' + u.businessId === view)}
                onBack={() => setView('feed')} 
            />
        )}
      </main>

      {/* FOOTER NAV */}
      <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-white/90 backdrop-blur-xl border-t border-gray-100 flex justify-around items-center h-20 px-8 z-50">
        <button onClick={() => setView('feed')} className={`p-4 rounded-2xl transition-all ${view === 'feed' ? 'bg-emerald-900 text-white shadow-lg shadow-emerald-200' : 'text-gray-300 hover:text-emerald-800'}`}>
            <Globe className="w-6 h-6" />
        </button>
        <button onClick={() => setView('manager')} className={`p-4 rounded-2xl transition-all ${view === 'manager' ? 'bg-emerald-900 text-white shadow-lg shadow-emerald-200' : 'text-gray-300 hover:text-emerald-800'}`}>
            <UserCircle className="w-6 h-6" />
        </button>
      </nav>
    </div>
  );
}

// --- SUB-COMPONENTS ---

function AuthScreen({ services, onComplete }) {
  const [isLogin, setIsLogin] = useState(true);
  const [form, setForm] = useState({ email: '', password: '', name: '', role: 'consumer' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      if (isLogin) {
        await signInWithEmailAndPassword(services.auth, form.email, form.password);
      } else {
        const cred = await createUserWithEmailAndPassword(services.auth, form.email, form.password);
        await setDoc(doc(services.db, 'artifacts', APP_ID_BASE, 'users', cred.user.uid, 'profile', 'info'), {
          uid: cred.user.uid,
          name: form.name,
          role: form.role,
          email: form.email,
          createdAt: serverTimestamp()
        });
      }
      onComplete();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="h-screen bg-emerald-950 flex flex-col items-center justify-center p-8 font-sans overflow-hidden">
      <div className="absolute inset-0 opacity-20 pointer-events-none">
        <div className="absolute top-[-10%] left-[-10%] w-64 h-64 rounded-full bg-emerald-400 blur-3xl animate-pulse" />
        <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 rounded-full bg-emerald-600 blur-3xl" />
      </div>

      <div className="w-full max-w-md z-10 space-y-8">
        <div className="text-center">
          <div className="inline-block p-4 bg-white/5 rounded-[2rem] backdrop-blur-md mb-4 border border-white/10">
            <Wine className="w-12 h-12 text-emerald-400" />
          </div>
          <h1 className="text-4xl font-black italic text-white uppercase tracking-tighter leading-none">PickPourPlay</h1>
          <p className="text-emerald-400 text-[9px] font-black uppercase tracking-[0.4em] mt-3">The Agritourism Network</p>
        </div>

        <div className="bg-white rounded-[2.5rem] p-8 shadow-2xl space-y-6">
          <div className="flex bg-gray-100 p-1.5 rounded-2xl">
            <button onClick={() => setIsLogin(true)} className={`flex-1 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition ${isLogin ? 'bg-white shadow-md text-emerald-900' : 'text-gray-400'}`}>Login</button>
            <button onClick={() => setIsLogin(false)} className={`flex-1 py-3 rounded-xl text-[10px] font-black uppercase tracking-widest transition ${!isLogin ? 'bg-white shadow-md text-emerald-900' : 'text-gray-400'}`}>Join</button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {!isLogin && (
              <>
                <div className="space-y-1">
                    <label className="text-[9px] font-black uppercase text-gray-400 ml-2">Full Name</label>
                    <input required placeholder="Jim Hopper" className="w-full p-4 bg-gray-50 rounded-xl font-bold text-emerald-900 border-none focus:ring-2 focus:ring-emerald-500" value={form.name} onChange={e => setForm({...form, name: e.target.value})} />
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => setForm({...form, role: 'consumer'})} className={`flex-1 p-3 rounded-xl border-2 text-[9px] font-black uppercase transition ${form.role === 'consumer' ? 'border-emerald-600 bg-emerald-50 text-emerald-900' : 'border-gray-100 text-gray-300'}`}>Visitor</button>
                  <button type="button" onClick={() => setForm({...form, role: 'business'})} className={`flex-1 p-3 rounded-xl border-2 text-[9px] font-black uppercase transition ${form.role === 'business' ? 'border-emerald-600 bg-emerald-50 text-emerald-900' : 'border-gray-100 text-gray-300'}`}>Business</button>
                </div>
              </>
            )}
            <div className="space-y-1">
                <label className="text-[9px] font-black uppercase text-gray-400 ml-2">Email</label>
                <input required type="email" placeholder="name@domain.com" className="w-full p-4 bg-gray-50 rounded-xl font-bold text-emerald-900 border-none" value={form.email} onChange={e => setForm({...form, email: e.target.value})} />
            </div>
            <div className="space-y-1">
                <label className="text-[9px] font-black uppercase text-gray-400 ml-2">Password</label>
                <input required type="password" placeholder="••••••••" className="w-full p-4 bg-gray-50 rounded-xl font-bold text-emerald-900 border-none" value={form.password} onChange={e => setForm({...form, password: e.target.value})} />
            </div>

            {error && (
                <div className="p-3 bg-red-50 text-red-600 rounded-xl flex items-start space-x-2">
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                    <p className="text-[10px] font-bold leading-tight">{error}</p>
                </div>
            )}

            <button disabled={loading} className="w-full bg-emerald-900 text-white py-5 rounded-2xl font-black uppercase tracking-widest shadow-xl flex items-center justify-center hover:bg-emerald-800 active:scale-95 transition">
                {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : isLogin ? 'Enter The Network' : 'Create Profile'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

function Feed({ businesses, updates, onView }) {
  return (
    <div className="p-6 space-y-10">
      <div className="flex justify-between items-end">
        <div className="space-y-1">
            <h2 className="text-4xl font-black uppercase italic tracking-tighter leading-none text-emerald-950">Live Pulses</h2>
            <p className="text-[10px] font-black text-emerald-600/50 uppercase tracking-[0.3em]">Real-time harvest activities</p>
        </div>
        <div className="bg-emerald-50 p-2 rounded-lg"><Globe className="w-5 h-5 text-emerald-700" /></div>
      </div>

      <div className="space-y-8">
        {businesses.length === 0 && (
          <div className="py-20 text-center space-y-4">
            <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto"><Database className="text-gray-200" /></div>
            <p className="text-xs font-black uppercase tracking-widest text-gray-300 italic">Scanning for local activity...</p>
          </div>
        )}

        {businesses.map(biz => {
          const latest = updates.find(u => u.businessId === biz.id);
          return (
            <div key={biz.id} onClick={() => onView(biz.id)} className="group cursor-pointer">
              <div className="relative h-64 rounded-[2.5rem] overflow-hidden shadow-xl shadow-emerald-900/5">
                <img src={biz.image || DEFAULT_IMG} className="w-full h-full object-cover group-hover:scale-105 transition duration-700 ease-out" />
                <div className="absolute inset-0 bg-gradient-to-t from-emerald-950 via-emerald-950/20 to-transparent" />
                
                <div className="absolute top-6 left-6 flex items-center space-x-2">
                  <span className="text-[8px] font-black bg-white/20 backdrop-blur-md text-white px-3 py-1 rounded-full uppercase tracking-widest border border-white/10">{biz.type}</span>
                  {latest && <div className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse shadow-[0_0_10px_rgba(52,211,153,0.8)]" />}
                </div>

                <div className="absolute bottom-8 left-8 right-8 text-white">
                  <h3 className="text-3xl font-black italic uppercase tracking-tighter leading-none">{biz.name}</h3>
                  <p className="text-[10px] font-bold opacity-60 flex items-center mt-2 tracking-widest uppercase">
                    <MapPin className="w-3 h-3 mr-1 text-emerald-400" /> {biz.location}
                  </p>
                </div>
              </div>

              {latest && (
                <div className="bg-white border border-emerald-50 p-6 rounded-[1.8rem] shadow-2xl -mt-10 mx-6 relative z-10 transition-transform group-hover:-translate-y-2">
                  <div className="flex items-start space-x-3">
                    <div className="mt-1 p-2 bg-emerald-50 rounded-xl"><Sparkles className="w-4 h-4 text-emerald-600" /></div>
                    <div>
                        <p className="text-[13px] font-black italic text-emerald-950 leading-relaxed">"{latest.content}"</p>
                        <p className="text-[9px] font-black text-gray-300 uppercase tracking-widest mt-2">{new Date(latest.createdAt?.seconds * 1000).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ManagerDashboard({ business, updates, services, user }) {
  const [content, setContent] = useState('');
  const [isDrafting, setIsDrafting] = useState(false);
  const [showSetup, setShowSetup] = useState(false);

  if (!business) {
    return (
        <div className="p-8 flex flex-col items-center justify-center space-y-8 min-h-[70vh]">
            <div className="p-10 bg-emerald-50 rounded-[4rem] text-emerald-200">
                <Store className="w-16 h-16" />
            </div>
            <div className="text-center space-y-3">
                <h3 className="text-3xl font-black uppercase italic tracking-tighter text-emerald-950 leading-none">Activate Host</h3>
                <p className="text-[10px] text-gray-400 font-black uppercase tracking-widest">Digital management for agritourism</p>
            </div>
            <button onClick={() => setShowSetup(true)} className="w-full bg-emerald-900 text-white py-6 rounded-2xl font-black uppercase tracking-widest shadow-2xl flex items-center justify-center hover:bg-emerald-800 transition">
                <Plus className="w-6 h-6 mr-2" /> Setup Business Profile
            </button>
            {showSetup && <Onboarding services={services} user={user} onClose={() => setShowSetup(false)} />}
        </div>
    );
  }

  const postUpdate = async () => {
    if (!content) return;
    try {
      await addDoc(collection(services.db, 'artifacts', APP_ID_BASE, 'public', 'data', 'updates'), {
        businessId: business.id,
        content,
        createdAt: serverTimestamp(),
        authorId: user.uid,
        type: 'status'
      });
      setContent('');
    } catch (e) { console.error(e); }
  };

  return (
    <div className="p-6 space-y-10">
      <div className="flex justify-between items-start">
        <div className="space-y-1">
            <h2 className="text-4xl font-black uppercase italic tracking-tighter leading-none text-emerald-950">{business.name}</h2>
            <div className="flex items-center space-x-2">
                <div className="w-2 h-2 bg-emerald-500 rounded-full" />
                <p className="text-[9px] font-black text-emerald-600 uppercase tracking-widest">Managed Host</p>
            </div>
        </div>
        <button onClick={() => setShowSetup(true)} className="p-3 bg-gray-50 rounded-2xl text-gray-400 hover:text-emerald-800"><Settings className="w-5 h-5"/></button>
      </div>

      <div className="bg-emerald-950 rounded-[3rem] p-8 text-white space-y-6 shadow-2xl relative overflow-hidden group">
        <div className="absolute top-0 right-0 p-8 opacity-10 group-hover:rotate-12 transition duration-700"><Wine className="w-24 h-24" /></div>
        
        <div className="flex items-center space-x-4 relative">
            <div className="p-3 bg-white/10 rounded-2xl backdrop-blur-md"><Sparkles className="w-6 h-6 text-emerald-400" /></div>
            <div>
                <h4 className="font-black uppercase tracking-[0.2em] text-[10px]">AI Social Manager</h4>
                <p className="text-emerald-400/60 text-[9px] font-bold italic">Drafting your daily pulse...</p>
            </div>
        </div>

        <textarea 
          placeholder="What's happening? (e.g., 'Picking Honeycrisp apples, $10 a bag!')"
          className="w-full bg-white/5 border-2 border-white/5 rounded-2xl p-6 text-white placeholder:text-white/20 focus:ring-4 focus:ring-emerald-400/20 focus:border-emerald-400/50 transition-all font-bold italic text-lg resize-none min-h-[140px]"
          value={content}
          onChange={e => setContent(e.target.value)}
        />
        
        <div className="flex gap-3">
            <button onClick={postUpdate} className="flex-1 bg-white text-emerald-950 py-5 rounded-2xl font-black uppercase tracking-widest shadow-xl flex items-center justify-center hover:scale-[1.02] active:scale-95 transition">
                <Send className="w-5 h-5 mr-3" /> Post Pulse
            </button>
            <button className="p-5 bg-white/10 rounded-2xl text-white hover:bg-white/20 transition"><Camera className="w-6 h-6" /></button>
        </div>
      </div>

      <div className="space-y-6">
        <div className="flex items-center space-x-2 px-2">
            <Clock className="w-4 h-4 text-gray-300" />
            <h4 className="font-black uppercase tracking-[0.3em] text-[10px] text-gray-300">Update History</h4>
        </div>
        <div className="space-y-4">
            {updates.length === 0 && <p className="text-center py-10 text-gray-200 font-black uppercase tracking-widest text-[10px]">No historical pulses found</p>}
            {updates.map(u => (
            <div key={u.id} className="bg-white border-2 border-gray-50 rounded-[2rem] p-6 shadow-sm flex items-start justify-between group">
                <div className="space-y-2">
                    <p className="text-sm font-black italic text-emerald-950 leading-relaxed">"{u.content}"</p>
                    <div className="flex items-center space-x-3 opacity-30">
                        <span className="text-[9px] font-black uppercase tracking-widest">{new Date(u.createdAt?.seconds * 1000).toLocaleDateString()}</span>
                        <span className="w-1 h-1 bg-gray-400 rounded-full" />
                        <span className="text-[9px] font-black uppercase tracking-widest">{u.type}</span>
                    </div>
                </div>
            </div>
            ))}
        </div>
      </div>
      {showSetup && <Onboarding services={services} user={user} existingData={business} onClose={() => setShowSetup(false)} />}
    </div>
  );
}

function Onboarding({ services, user, onClose, existingData }) {
  const [form, setForm] = useState(existingData || { name: '', type: 'Winery', location: '', description: '' });
  const [loading, setLoading] = useState(false);

  const save = async () => {
    setLoading(true);
    try {
      if (existingData?.id) {
        await updateDoc(doc(services.db, 'artifacts', APP_ID_BASE, 'public', 'data', 'businesses', existingData.id), form);
      } else {
        await addDoc(collection(services.db, 'artifacts', APP_ID_BASE, 'public', 'data', 'businesses'), {
          ...form,
          ownerId: user.uid,
          image: DEFAULT_IMG,
          createdAt: serverTimestamp()
        });
      }
      onClose();
    } catch (e) { console.error(e); } finally { setLoading(false); }
  };

  return (
    <div className="fixed inset-0 bg-white z-[100] p-8 flex flex-col font-sans overflow-y-auto">
      <div className="flex justify-between items-center mb-10">
        <button onClick={onClose} className="p-3 bg-gray-50 rounded-2xl"><X className="w-6 h-6 text-gray-400" /></button>
        <h3 className="font-black uppercase tracking-tighter text-xl italic text-emerald-950">Host Configuration</h3>
        <div className="w-12" />
      </div>
      
      <div className="space-y-6 flex-1">
        <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-widest text-emerald-600 ml-2">Entity Name</label>
            <input placeholder="e.g., Elderwood Vineyard" className="w-full p-5 bg-gray-50 rounded-2xl font-bold text-emerald-900 border-none ring-2 ring-transparent focus:ring-emerald-500 transition" value={form.name} onChange={e => setForm({...form, name: e.target.value})} />
        </div>
        
        <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-widest text-emerald-600 ml-2">Industry Focus</label>
            <select className="w-full p-5 bg-gray-50 rounded-2xl font-black uppercase text-[10px] tracking-[0.2em] border-none appearance-none" value={form.type} onChange={e => setForm({...form, type: e.target.value})}>
                <option>Winery</option><option>Brewery</option><option>Farm Stand</option><option>Orchard</option><option>Maple Sugar Shack</option>
            </select>
        </div>

        <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-widest text-emerald-600 ml-2">Primary Location</label>
            <div className="relative">
                <MapPin className="absolute left-5 top-5 w-5 h-5 text-gray-300" />
                <input placeholder="e.g., Napa, CA" className="w-full p-5 pl-12 bg-gray-50 rounded-2xl font-bold text-emerald-900 border-none" value={form.location} onChange={e => setForm({...form, location: e.target.value})} />
            </div>
        </div>

        <div className="space-y-2">
            <label className="text-[10px] font-black uppercase tracking-widest text-emerald-600 ml-2">Brand Story</label>
            <textarea placeholder="Describe the experience for visitors..." className="w-full p-6 bg-gray-50 rounded-[2rem] font-medium text-emerald-950 h-48 border-none resize-none leading-relaxed" value={form.description} onChange={e => setForm({...form, description: e.target.value})} />
        </div>

        <button disabled={loading} onClick={save} className="w-full bg-emerald-900 text-white py-6 rounded-3xl font-black uppercase tracking-[0.3em] shadow-2xl hover:bg-emerald-800 active:scale-95 transition-all mt-6 flex items-center justify-center">
            {loading ? <Loader2 className="w-6 h-6 animate-spin" /> : existingData ? 'Update Profile' : 'Activate Host'}
        </button>
      </div>
    </div>
  );
}

function BusinessDetail({ business, updates, onBack }) {
    if (!business) return null;
    
    return (
        <div className="space-y-0 animate-in fade-in slide-in-from-bottom-4 duration-500">
            <div className="relative h-[450px]">
                <img src={business.image || DEFAULT_IMG} className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-white via-white/20 to-transparent" />
                
                <button onClick={onBack} className="absolute top-8 left-8 bg-white/40 backdrop-blur-xl p-4 rounded-3xl text-emerald-950 shadow-xl border border-white/20 hover:scale-110 active:scale-90 transition">
                    <ChevronLeft className="w-6 h-6" />
                </button>

                <div className="absolute bottom-10 left-10 right-10 space-y-4">
                    <span className="text-[10px] font-black bg-emerald-900 text-white px-4 py-1.5 rounded-full uppercase tracking-[0.3em]">{business.type}</span>
                    <h2 className="text-6xl font-black italic uppercase tracking-tighter text-emerald-950 leading-[0.85]">{business.name}</h2>
                    <div className="flex items-center space-x-4">
                        <div className="flex items-center text-[10px] font-black uppercase tracking-widest text-emerald-700/60">
                            <MapPin className="w-3 h-3 mr-1" /> {business.location}
                        </div>
                        <div className="flex items-center text-[10px] font-black uppercase tracking-widest text-emerald-700/60">
                            <Info className="w-3 h-3 mr-1" /> Open Today
                        </div>
                    </div>
                </div>
            </div>

            <div className="px-10 pb-32 space-y-16">
                <div className="space-y-6">
                    <h4 className="text-[10px] font-black uppercase tracking-[0.4em] text-emerald-200">The Story</h4>
                    <p className="text-xl font-bold text-emerald-900/80 leading-relaxed italic">
                        {business.description || "Experience the finest local harvests and traditional methods in a breathtaking setting."}
                    </p>
                </div>

                <div className="space-y-10">
                    <div className="flex items-center justify-between border-b-2 border-emerald-50 pb-4">
                        <h4 className="text-[10px] font-black uppercase tracking-[0.4em] text-emerald-300">Live Pulse Feed</h4>
                        <div className="flex space-x-1">
                            <div className="w-1 h-1 bg-emerald-200 rounded-full" />
                            <div className="w-1 h-1 bg-emerald-400 rounded-full" />
                            <div className="w-1 h-1 bg-emerald-600 rounded-full" />
                        </div>
                    </div>

                    {updates.length === 0 && (
                        <div className="py-12 text-center bg-gray-50 rounded-[3rem] border-2 border-dashed border-gray-100">
                             <p className="text-gray-300 text-xs font-black uppercase tracking-widest italic">No pulses recorded yet</p>
                        </div>
                    )}

                    <div className="space-y-12">
                        {updates.map((u, i) => (
                            <div key={u.id} className="relative pl-12">
                                <div className="absolute top-0 left-0 w-[2px] h-full bg-emerald-50">
                                    <div className="absolute top-2 -left-[5px] w-3 h-3 bg-white border-2 border-emerald-500 rounded-full shadow-[0_0_10px_rgba(16,185,129,0.3)]" />
                                </div>
                                <div className="space-y-3">
                                    <p className="text-3xl font-black italic text-emerald-950 tracking-tighter leading-none group">
                                        "{u.content}"
                                    </p>
                                    <div className="flex items-center space-x-4">
                                        <span className="text-[9px] font-black text-emerald-600/30 uppercase tracking-[0.2em]">
                                            {new Date(u.createdAt?.seconds * 1000).toLocaleDateString(undefined, {month: 'short', day: 'numeric'})}
                                        </span>
                                        <ChevronRight className="w-3 h-3 text-emerald-100" />
                                        <span className="text-[9px] font-black text-emerald-600/30 uppercase tracking-[0.2em]">
                                            {new Date(u.createdAt?.seconds * 1000).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}