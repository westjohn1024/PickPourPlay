import React, { useState, useEffect, useRef } from 'react';
import { 
  MapPin, 
  Calendar, 
  Camera, 
  Mic, 
  Send, 
  Sparkles, 
  Menu, 
  X, 
  ChevronLeft,
  Clock, 
  User,
  Search,
  Wine,
  Beer,
  Sprout,
  Edit3,
  ExternalLink,
  Phone,
  Globe,
  Navigation,
  Share2,
  Image as ImageIcon,
  Loader2
} from 'lucide-react';

// Firebase Imports
import { initializeApp, getApps, getApp } from "firebase/app";
import { 
  getAuth, 
  signInAnonymously, 
  signInWithCustomToken, 
  onAuthStateChanged 
} from "firebase/auth";
import { 
  getFirestore, 
  collection, 
  addDoc, 
  onSnapshot, 
  serverTimestamp 
} from "firebase/firestore";

// --- Configuration Logic ---
// We use a safe accessor for import.meta to avoid build errors in older target environments.
const getMetaEnv = () => {
  try {
    // Attempt to access import.meta.env safely
    return import.meta.env;
  } catch (e) {
    return {};
  }
};

const env = getMetaEnv();
const isLocal = !!env.VITE_FIREBASE_API_KEY;

// Resolve Firebase Config
const getFirebaseConfig = () => {
  if (isLocal) {
    return {
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: env.VITE_FIREBASE_APP_ID,
    };
  }
  // Fallback to internal preview globals
  try {
    return JSON.parse(typeof __firebase_config !== 'undefined' ? __firebase_config : '{}');
  } catch (e) {
    return {};
  }
};

const firebaseConfig = getFirebaseConfig();

// Resolve App ID and Gemini Key
const appId = isLocal 
  ? (env.VITE_FIREBASE_APP_STORAGE_ID || 'ppp-local-default')
  : (typeof __app_id !== 'undefined' ? __app_id : 'default-app-id');

const geminiKey = isLocal ? (env.VITE_GEMINI_API_KEY || "") : "";

// Initialize Firebase safely
let app, auth, db;
if (firebaseConfig.apiKey) {
  app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  auth = getAuth(app);
  db = getFirestore(app);
}

const APP_NAME = "PickPourPlay";
const PRIMARY_COLOR = "bg-emerald-700"; 

const MOCK_BUSINESSES = [
  {
    id: "winery_001",
    name: "Golden Valley Vineyards",
    type: "Winery",
    icon: <Wine className="w-5 h-5" />,
    description: "Family-owned vineyard with scenic views, daily tastings, and award-winning estate wines.",
    location: "123 Vine Way, Napa Valley, CA",
    phone: "(555) 123-4567",
    website: "www.goldenvalley.wine",
    hours: "10:00 AM - 6:00 PM",
    image: "https://images.unsplash.com/photo-1506377247377-2a5b3b417ebb?auto=format&fit=crop&q=80&w=1200"
  }
];

export default function App() {
  const [user, setUser] = useState(null);
  const [view, setView] = useState('consumer-feed'); 
  const [selectedBusiness, setSelectedBusiness] = useState(null);
  const [updates, setUpdates] = useState([]);
  const [myBusiness, setMyBusiness] = useState(MOCK_BUSINESSES[0]);
  const [error, setError] = useState(null);
  
  useEffect(() => {
    if (!auth) {
      setError("Firebase Configuration Missing. Ensure your .env file contains VITE_FIREBASE_API_KEY.");
      return;
    }

    const initAuth = async () => {
      try {
        if (!isLocal && typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) { 
        console.error("Auth error:", err); 
        setError("Failed to authenticate with Firebase.");
      }
    };

    initAuth();
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user || !db) return;

    const q = collection(db, 'artifacts', appId, 'public', 'data', 'ppp_updates');
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      const sorted = docs.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      setUpdates(sorted);
    }, (err) => { 
      console.error("Firestore Error:", err); 
    });

    return () => unsubscribe();
  }, [user]);

  const goHome = () => { setView('consumer-feed'); setSelectedBusiness(null); };

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-red-50 text-red-800 text-center">
        <div>
          <h2 className="text-xl font-bold mb-2">Initialization Error</h2>
          <p>{error}</p>
        </div>
      </div>
    );
  }

  const renderContent = () => {
    switch (view) {
      case 'consumer-feed':
        return <ConsumerFeed businesses={MOCK_BUSINESSES} onSelect={(biz) => { setSelectedBusiness(biz); setView('business-detail'); }} updates={updates} />;
      case 'business-detail':
        return <BusinessDetail business={selectedBusiness} updates={updates.filter(u => u.businessId === selectedBusiness.id)} onBack={goHome} onOpenPublic={() => setView('public-site')} />;
      case 'public-site':
        return <PublicLandingPage business={selectedBusiness} updates={updates.filter(u => u.businessId === selectedBusiness.id)} onBack={() => setView('business-detail')} />;
      case 'manager-dashboard':
        return <ManagerDashboard business={myBusiness} updates={updates.filter(u => u.businessId === myBusiness.id)} onCreate={() => setView('create-update')} onViewPublic={() => { setSelectedBusiness(myBusiness); setView('public-site'); }} />;
      case 'create-update':
        return <UpdateCreator business={myBusiness} user={user} onCancel={() => setView('manager-dashboard')} onSuccess={() => setView('manager-dashboard')} />;
      default:
        return <ConsumerFeed businesses={MOCK_BUSINESSES} onSelect={goHome} updates={updates} />;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 font-sans text-gray-900">
      {view !== 'public-site' && (
        <nav className={`${PRIMARY_COLOR} text-white shadow-md sticky top-0 z-50`}>
          <div className="max-w-md mx-auto px-4 h-16 flex items-center justify-between">
            <div className="flex items-center space-x-2 cursor-pointer" onClick={goHome}>
              <Wine className="w-6 h-6" />
              <span className="font-bold text-lg">{APP_NAME}</span>
            </div>
            <button 
              onClick={() => view.includes('manager') || view === 'create-update' ? goHome() : setView('manager-dashboard')}
              className="text-xs font-semibold bg-black/20 px-3 py-1.5 rounded-full hover:bg-black/30 transition"
            >
              {view.includes('manager') || view === 'create-update' ? 'Exit Manager' : 'Owner Hub'}
            </button>
          </div>
        </nav>
      )}

      <main className={`${view === 'public-site' ? '' : 'max-w-md mx-auto'} bg-white min-h-screen shadow-xl`}>
        {renderContent()}
      </main>
    </div>
  );
}

function UpdateCreator({ business, user, onCancel, onSuccess }) {
  const [step, setStep] = useState('input');
  const [rawInput, setRawInput] = useState('');
  const [generatedContent, setGeneratedContent] = useState('');
  const [tone, setTone] = useState('Exciting');
  const [loading, setLoading] = useState(false);
  const [selectedImage, setSelectedImage] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const fileInputRef = useRef(null);

  const handleImageSelect = (e) => {
    const file = e.target.files[0];
    if (file) {
      setSelectedImage(file);
      const reader = new FileReader();
      reader.onloadend = () => setImagePreview(reader.result);
      reader.readAsDataURL(file);
    }
  };

  const generateWithVision = async () => {
    if (!geminiKey) {
      setGeneratedContent(rawInput || "New update from the farm!");
      setStep('preview');
      return;
    }

    setLoading(true);
    setStep('generating');
    
    try {
      const base64Image = imagePreview.split(',')[1];
      const prompt = `You are a social media manager for ${business.name}. Look at this photo. Draft a short, engaging daily update (under 280 chars) in a ${tone} tone. Context: "${rawInput}"`;

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${geminiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{
              parts: [
                { text: prompt },
                { inlineData: { mimeType: selectedImage.type, data: base64Image } }
              ]
            }]
          })
        }
      );

      const data = await response.json();
      setGeneratedContent(data.candidates?.[0]?.content?.parts?.[0]?.text || rawInput);
      setStep('preview');
    } catch (error) {
      console.error("AI Error:", error);
      setGeneratedContent(rawInput || "New update from the farm!");
      setStep('preview');
    } finally {
      setLoading(false);
    }
  };

  const publishUpdate = async () => {
    if (!user || !db) return; 
    setLoading(true);
    try {
      await addDoc(collection(db, 'artifacts', appId, 'public', 'data', 'ppp_updates'), {
        businessId: business.id,
        content: generatedContent,
        createdAt: serverTimestamp(),
        authorId: user.uid,
        aiGenerated: true
      });
      onSuccess();
    } catch (e) { 
      console.error("Publish Error:", e);
    } finally { 
      setLoading(false); 
    }
  };

  return (
    <div className="h-full flex flex-col bg-white">
      <div className="px-4 py-4 border-b flex items-center justify-between">
        <button onClick={onCancel} className="p-1 hover:bg-gray-100 rounded-full"><X className="w-6 h-6" /></button>
        <span className="font-bold uppercase tracking-tight">Create Pulse</span>
        <div className="w-6"></div>
      </div>

      <div className="flex-1 p-6 overflow-y-auto">
        {step === 'input' && (
          <div className="space-y-6">
            <textarea 
              value={rawInput} 
              onChange={(e) => setRawInput(e.target.value)} 
              placeholder="What's happening at the farm today?" 
              className="w-full p-4 bg-gray-50 rounded-2xl border-none focus:ring-2 focus:ring-emerald-500 min-h-[120px] text-lg"
            />

            <div className="space-y-3">
              <label className="text-xs font-black uppercase tracking-widest text-gray-400">Visual Context</label>
              <input type="file" hidden ref={fileInputRef} accept="image/*" onChange={handleImageSelect} />
              
              {!imagePreview ? (
                <button 
                  onClick={() => fileInputRef.current.click()}
                  className="w-full border-2 border-dashed rounded-2xl p-10 flex flex-col items-center justify-center text-gray-400 hover:bg-gray-50 hover:text-emerald-600 transition group"
                >
                  <Camera className="w-10 h-10 mb-2 group-hover:scale-110 transition" />
                  <span className="text-xs font-bold uppercase">Snap Photo / Upload Menu</span>
                </button>
              ) : (
                <div className="relative rounded-2xl overflow-hidden shadow-lg">
                  <img src={imagePreview} className="w-full h-48 object-cover" alt="Preview" />
                  <button 
                    onClick={() => { setImagePreview(null); setSelectedImage(null); }}
                    className="absolute top-2 right-2 bg-black/50 text-white p-1 rounded-full hover:bg-black/70"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-3">
               <label className="text-xs font-black uppercase tracking-widest text-gray-400">Vibe</label>
               <div className="flex gap-2">
                 {['Exciting', 'Chill', 'Urgent'].map(t => (
                   <button 
                    key={t} 
                    onClick={() => setTone(t)} 
                    className={`px-4 py-2 rounded-full text-xs font-bold uppercase transition ${tone === t ? 'bg-emerald-700 text-white shadow-md' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}
                   >
                     {t}
                   </button>
                 ))}
               </div>
            </div>
          </div>
        )}

        {step === 'generating' && (
          <div className="h-full flex flex-col items-center justify-center space-y-4">
             <Loader2 className="w-12 h-12 text-emerald-600 animate-spin" />
             <p className="font-black text-xs uppercase tracking-widest text-emerald-800">AI Vision Analyzing...</p>
          </div>
        )}

        {step === 'preview' && (
          <div className="space-y-6">
            <div className="bg-emerald-50 p-6 rounded-2xl border border-emerald-100 shadow-inner">
               <textarea 
                value={generatedContent} 
                onChange={(e) => setGeneratedContent(e.target.value)}
                className="w-full bg-transparent border-none focus:ring-0 font-medium text-lg text-emerald-900 leading-relaxed"
                rows={6}
               />
            </div>
            <div className="flex items-center space-x-2 text-purple-600 text-xs font-bold uppercase tracking-widest">
              <Sparkles className="w-4 h-4" /> <span>AI Vision Crafted</span>
            </div>
          </div>
        )}
      </div>

      <div className="p-4 border-t bg-gray-50">
        {step === 'input' && (
          <button 
            onClick={selectedImage ? generateWithVision : () => setStep('preview')} 
            className="w-full bg-gray-900 text-white font-black py-5 rounded-2xl shadow-xl flex items-center justify-center space-x-2 active:scale-95 transition hover:bg-black"
          >
            {selectedImage ? <><Sparkles className="w-5 h-5" /> <span>Draft with AI</span></> : <span>Write Manual Post</span>}
          </button>
        )}
        {step === 'preview' && (
          <div className="space-y-3">
            <button 
              onClick={publishUpdate} 
              disabled={loading}
              className="w-full bg-emerald-700 text-white font-black py-5 rounded-2xl shadow-xl flex items-center justify-center space-x-2 disabled:opacity-50 hover:bg-emerald-800 transition"
            >
              {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <><Send className="w-5 h-5" /> <span>Publish to Live Site</span></>}
            </button>
            <button 
              onClick={() => setStep('input')} 
              className="w-full text-gray-400 text-xs font-bold uppercase tracking-widest py-2"
            >
              Go Back & Edit
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function ConsumerFeed({ businesses, onSelect, updates }) {
  return (
    <div className="p-4 space-y-6">
      <h1 className="text-2xl font-black uppercase tracking-tight">The Local Pulse</h1>
      <div className="space-y-4">
        {businesses.map(biz => (
          <div key={biz.id} onClick={() => onSelect(biz)} className="cursor-pointer group bg-white rounded-2xl overflow-hidden border border-gray-100 shadow-sm hover:shadow-md transition">
            <div className="h-48 overflow-hidden">
              <img src={biz.image} className="w-full h-full object-cover group-hover:scale-105 transition duration-500" alt={biz.name} />
            </div>
            <div className="p-4">
              <h3 className="font-bold text-lg">{biz.name}</h3>
              <p className="text-xs text-gray-400 font-bold uppercase flex items-center mt-1"><MapPin className="w-3 h-3 mr-1" /> {biz.location}</p>
              
              {updates.filter(u => u.businessId === biz.id).length > 0 && (
                <div className="mt-3 bg-emerald-50 text-emerald-800 p-3 rounded-xl text-sm italic border-l-2 border-emerald-400 line-clamp-2">
                  "{updates.filter(u => u.businessId === biz.id)[0].content}"
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ManagerDashboard({ business, updates, onCreate, onViewPublic }) {
  return (
    <div className="p-5 space-y-8">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-black uppercase italic tracking-tighter">Business Console</h2>
        <button onClick={onViewPublic} className="text-emerald-700 font-bold text-xs uppercase flex items-center hover:underline">
          Live Site <ExternalLink className="ml-1 w-3 h-3" />
        </button>
      </div>
      
      <button onClick={onCreate} className="w-full bg-emerald-700 text-white p-8 rounded-3xl shadow-xl flex flex-col items-center justify-center space-y-3 active:scale-95 transition hover:bg-emerald-800">
        <Camera className="w-10 h-10" /> 
        <span className="font-black text-xl uppercase tracking-widest">New Daily Pulse</span>
      </button>

      <div className="space-y-4">
        <label className="text-[10px] font-black uppercase tracking-widest text-gray-400 ml-1">Pulse History</label>
        {updates.length === 0 ? (
          <div className="text-center py-10 bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200">
            <p className="text-gray-400 text-xs font-bold uppercase">No pulses sent yet</p>
          </div>
        ) : (
          updates.map(u => (
            <div key={u.id} className="bg-white border rounded-2xl p-4 shadow-sm hover:shadow transition">
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded uppercase tracking-widest">Active</span>
                <span className="text-[10px] text-gray-400 font-medium">
                  {u.createdAt?.seconds ? new Date(u.createdAt.seconds * 1000).toLocaleDateString() : 'Just now'}
                </span>
              </div>
              <p className="text-sm font-medium text-gray-800 leading-relaxed italic">"{u.content}"</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

function BusinessDetail({ business, updates, onBack, onOpenPublic }) {
  return (
    <div className="min-h-screen bg-white">
      <div className="relative h-64 shadow-inner">
        <img src={business.image} className="w-full h-full object-cover" alt={business.name} />
        <button onClick={onBack} className="absolute top-4 left-4 bg-black/30 backdrop-blur-md p-2 rounded-full text-white hover:bg-black/50 transition"><ChevronLeft /></button>
      </div>
      <div className="p-6">
        <div className="flex justify-between items-start mb-4">
          <h1 className="text-3xl font-black tracking-tighter leading-none">{business.name}</h1>
          <span className="bg-emerald-100 text-emerald-700 text-[10px] font-black px-2 py-1 rounded uppercase">{business.type}</span>
        </div>
        
        <button onClick={onOpenPublic} className="w-full bg-emerald-700 text-white py-4 rounded-2xl font-black uppercase tracking-widest text-sm shadow-lg active:scale-95 transition flex items-center justify-center space-x-2">
           <Globe className="w-4 h-4" /> <span>Visit Digital Storefront</span>
        </button>

        <div className="mt-10 space-y-6">
           <h3 className="font-black text-xs uppercase tracking-widest text-gray-400 flex items-center">
             <Clock className="w-3 h-3 mr-2" /> Live Daily Pulse
           </h3>
           {updates.length > 0 ? (
             <div className="space-y-6">
               {updates.map(u => (
                 <div key={u.id} className="border-l-4 border-emerald-600 pl-4 py-1">
                    <p className="text-xl font-medium text-gray-800 leading-relaxed italic">"{u.content}"</p>
                    <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mt-2 block">
                      Posted {u.createdAt?.seconds ? new Date(u.createdAt.seconds * 1000).toLocaleDateString() : 'Today'}
                    </span>
                 </div>
               ))}
             </div>
           ) : (
             <p className="text-gray-400 italic">No recent updates. Check back tomorrow!</p>
           )}
        </div>

        <div className="mt-12 pt-8 border-t space-y-4">
          <p className="text-sm text-gray-600 leading-relaxed">{business.description}</p>
          <div className="grid grid-cols-2 gap-4">
            <div className="p-3 bg-gray-50 rounded-xl">
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Location</p>
              <p className="text-xs font-bold">{business.location}</p>
            </div>
            <div className="p-3 bg-gray-50 rounded-xl">
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Hours</p>
              <p className="text-xs font-bold">{business.hours}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function PublicLandingPage({ business, updates, onBack }) {
  return (
    <div className="bg-white min-h-screen">
      <button onClick={onBack} className="fixed top-4 left-4 z-50 bg-black/40 backdrop-blur-md text-white p-2 rounded-full hover:bg-black/60 transition"><ChevronLeft /></button>
      <div className="h-[60vh] relative">
        <img src={business.image} className="w-full h-full object-cover" alt={business.name} />
        <div className="absolute inset-0 bg-gradient-to-t from-white via-transparent to-transparent" />
        <div className="absolute bottom-12 left-8 right-8 text-black">
          <h1 className="text-6xl font-black mb-2 uppercase italic tracking-tighter drop-shadow-sm">{business.name}</h1>
          <p className="text-sm font-black opacity-60 uppercase tracking-widest flex items-center">
            <MapPin className="w-4 h-4 mr-2" /> {business.location}
          </p>
        </div>
      </div>
      <div className="max-w-4xl mx-auto px-8 pb-20">
        <div className="flex items-center space-x-4 mb-12">
          <div className="w-4 h-4 bg-red-500 rounded-full animate-pulse shadow-[0_0_15px_rgba(239,68,68,0.5)]" />
          <h2 className="text-3xl font-black uppercase tracking-tight">Live Pulse Feed</h2>
        </div>

        <div className="space-y-16">
           {updates.length > 0 ? (
             updates.map(u => (
               <div key={u.id} className="space-y-4 group">
                 <div className="flex items-center space-x-3">
                   <span className="text-xs font-black text-emerald-600 bg-emerald-50 px-3 py-1 rounded-full uppercase tracking-tighter">Verified Official Update</span>
                   <span className="h-px bg-gray-100 flex-1" />
                 </div>
                 <p className="text-3xl md:text-5xl font-medium leading-tight italic text-gray-800 group-hover:text-emerald-900 transition duration-300">
                   "{u.content}"
                 </p>
                 <div className="text-[11px] font-black text-gray-400 uppercase tracking-widest pt-2">
                   {u.createdAt?.seconds ? new Date(u.createdAt.seconds * 1000).toLocaleDateString() : 'Updated Moments Ago'}
                 </div>
               </div>
             ))
           ) : (
             <div className="py-20 text-center">
               <p className="text-gray-300 text-2xl font-bold uppercase tracking-widest italic">Signal is quiet today...</p>
               <p className="text-gray-400 text-sm mt-2 font-medium">Follow us for real-time updates direct from the farm.</p>
             </div>
           )}
        </div>

        <div className="mt-32 pt-16 border-t grid grid-cols-1 md:grid-cols-2 gap-12">
          <div className="space-y-6">
            <h3 className="font-black text-xl uppercase italic">About the Estate</h3>
            <p className="text-gray-600 leading-relaxed text-lg">{business.description}</p>
          </div>
          <div className="bg-gray-50 p-8 rounded-3xl space-y-6">
            <h3 className="font-black text-xl uppercase italic">Visit Us</h3>
            <div className="space-y-4 font-bold text-gray-800">
              <p className="flex items-center"><MapPin className="w-5 h-5 mr-3 text-emerald-700" /> {business.location}</p>
              <p className="flex items-center"><Clock className="w-5 h-5 mr-3 text-emerald-700" /> {business.hours}</p>
              <p className="flex items-center"><Phone className="w-5 h-5 mr-3 text-emerald-700" /> {business.phone}</p>
              <a href={`https://${business.website}`} className="flex items-center text-emerald-700 hover:underline"><Globe className="w-5 h-5 mr-3" /> {business.website}</a>
            </div>
          </div>
        </div>
      </div>
      
      <footer className="bg-black text-white py-12 px-8 text-center">
         <div className="flex items-center justify-center space-x-2 mb-4">
            <Wine className="w-5 h-5 text-emerald-500" />
            <span className="font-black uppercase tracking-widest text-sm">Powered by PickPourPlay</span>
         </div>
         <p className="text-[10px] opacity-40 uppercase tracking-widest">Connect with local makers in real time</p>
      </footer>
    </div>
  );
}