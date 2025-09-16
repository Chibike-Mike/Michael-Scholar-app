import React, { useState, useEffect, createContext, useContext, useCallback } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword, onAuthStateChanged, signOut } from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, collection, getDocs, updateDoc, increment, arrayUnion } from 'firebase/firestore';
import { GoogleGenerativeAI } from '@google/generative-ai';
import MarkdownIt from 'markdown-it';

// --- Firebase Configuration ---
const firebaseConfig = {
  apiKey: "YOUR_FIREBASE_API_KEY", // Replace with your actual Firebase API Key
  authDomain: "your-project-id.firebaseapp.com",
  projectId: "your-project-id",
  storageBucket: "your-project-id.appspot.com",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// --- Auth Context ---
const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [currentUserData, setCurrentUserData] = useState(null);
  const [loadingAuth, setLoadingAuth] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setCurrentUser(user);
      if (user) {
        const userDocRef = doc(db, "users", user.uid);
        const userDoc = await getDoc(userDocRef);
        if (userDoc.exists()) {
          setCurrentUserData(userDoc.data());
        } else {
          // If user exists in auth but not in Firestore, create basic data
          const newUserData = {
            email: user.email,
            points: 0,
            completedSubTopics: [],
            createdAt: new Date(),
          };
          await setDoc(userDocRef, newUserData);
          setCurrentUserData(newUserData);
        }
      } else {
        setCurrentUserData(null);
      }
      setLoadingAuth(false);
    });
    return unsubscribe;
  }, []);

  const signup = async (email, password) => {
    const userCredential = await createUserWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;
    const userDocRef = doc(db, "users", user.uid);
    const newUserData = {
      email: user.email,
      points: 0,
      completedSubTopics: [],
      createdAt: new Date(),
    };
    await setDoc(userDocRef, newUserData);
    setCurrentUserData(newUserData);
    return user;
  };

  const login = async (email, password) => {
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;
    const userDocRef = doc(db, "users", user.uid);
    const userDoc = await getDoc(userDocRef);
    if (userDoc.exists()) {
      setCurrentUserData(userDoc.data());
    } else {
      // Should ideally not happen if data is created on signup
      const newUserData = { email: user.email, points: 0, completedSubTopics: [], createdAt: new Date() };
      await setDoc(userDocRef, newUserData);
      setCurrentUserData(newUserData);
    }
    return user;
  };

  const logout = () => signOut(auth);

  const updateUserData = async (data) => {
    if (currentUser) {
      const userDocRef = doc(db, "users", currentUser.uid);
      await updateDoc(userDocRef, data);
      setCurrentUserData(prevData => ({ ...prevData, ...data }));
    }
  };

  const value = {
    currentUser,
    currentUserData,
    loadingAuth,
    signup,
    login,
    logout,
    updateUserData
  };

  return (
    <AuthContext.Provider value={value}>
      {!loadingAuth && children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);

// --- AI Setup ---
const AI_KEY = "AIzaSyAZ1kIK69YA9DKlsMS8h0ayI3ZPjDOWln8"; // THIS SHOULD BE IN AN ENV VARIABLE FOR PRODUCTION!
const genAI = AI_KEY ? new GoogleGenerativeAI(AI_KEY) : null;
const model = genAI ? genAI.getGenerativeModel({ model: "gemini-pro" }) : null;

// --- Components ---

const AILoadingSpinner = () => (
  <div className="flex justify-center items-center py-4">
    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-emerald-400"></div>
    <span className="ml-3 text-emerald-300">Generating AI response...</span>
  </div>
);

const MarkdownRenderer = ({ content }) => {
  // Using a proper markdown parser for better handling
  const md = new MarkdownIt();
  return (
    <div
      className="prose prose-invert max-w-none text-emerald-100 markdown-content" // Adjust for new color scheme
      dangerouslySetInnerHTML={{ __html: md.render(content) }}
    />
  );
};

const Header = ({ onLogout }) => {
  const { currentUserData } = useAuth();
  return (
    <header className="flex justify-between items-center p-4 bg-blue-800 shadow-lg text-emerald-50">
      <h1 className="text-3xl font-bold">Michael's Scholar App</h1>
      <div className="flex items-center space-x-4">
        {currentUserData && (
          <span className="text-lg">Points: {currentUserData.points}</span>
        )}
        <button
          onClick={onLogout}
          className="bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-4 rounded-full transition duration-300 ease-in-out transform hover:scale-105"
        >
          Logout
        </button>
      </div>
    </header>
  );
};

const Sidebar = ({ onNavigate, currentPage }) => {
  const navItems = [
    { name: "Dashboard", page: "dashboard", icon: "📊" },
    { name: "Calculator", page: "calculator", icon: "🧮" },
    { name: "Currency Converter", page: "currency", icon: "💰" },
    { name: "Study Hub", page: "study", icon: "📚" },
  ];

  return (
    <nav className="w-64 bg-blue-900 text-emerald-50 flex flex-col p-4 shadow-xl">
      <div className="text-2xl font-semibold mb-8 text-emerald-300">Menu</div>
      <ul>
        {navItems.map((item) => (
          <li key={item.page} className="mb-2">
            <button
              onClick={() => onNavigate(item.page)}
              className={`flex items-center w-full text-left py-3 px-4 rounded-lg transition duration-200 ease-in-out
                ${currentPage === item.page
                  ? "bg-emerald-600 text-white shadow-md font-bold"
                  : "hover:bg-blue-700 hover:text-emerald-200"
                }`}
            >
              <span className="mr-3 text-xl">{item.icon}</span>
              <span className="text-lg">{item.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
};

const Calculator = () => {
  const [input, setInput] = useState("0");
  const [result, setResult] = useState("");

  const handleInput = (value) => {
    if (input === "0" && value !== ".") {
      setInput(value);
    } else {
      setInput((prev) => prev + value);
    }
  };

  const clearInput = () => {
    setInput("0");
    setResult("");
  };

  const backspace = () => {
    setInput((prev) => (prev.length > 1 ? prev.slice(0, -1) : "0"));
    setResult("");
  };

  const calculateResult = () => {
    try {
      setResult(eval(input).toString()); // WARNING: eval() is unsafe for untrusted input. For a real app, use a math expression parser library.
    } catch (e) {
      setResult("Error");
    }
  };

  const buttonClass = "bg-blue-700 hover:bg-blue-600 text-white font-bold py-4 rounded-xl text-xl transition transform hover:scale-105 duration-200";
  const operatorClass = "bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-4 rounded-xl text-xl transition transform hover:scale-105 duration-200";

  return (
    <div className="flex flex-col items-center p-8 bg-blue-700 rounded-3xl shadow-2xl max-w-lg mx-auto my-8 border-2 border-emerald-400">
      <h2 className="text-4xl font-extrabold mb-8 text-emerald-200">Calculator</h2>
      <div className="w-full bg-blue-900 p-6 rounded-2xl mb-6 shadow-inner border-b-4 border-emerald-500">
        <div className="text-emerald-300 text-xl text-right mb-2 truncate h-8">{result}</div>
        <div className="text-white text-5xl font-light text-right truncate h-12">{input}</div>
      </div>
      <div className="grid grid-cols-4 gap-4 w-full">
        <button onClick={clearInput} className={`${operatorClass} col-span-2 bg-red-700 hover:bg-red-600`}>AC</button>
        <button onClick={backspace} className={operatorClass}>←</button>
        <button onClick={() => handleInput("/")} className={operatorClass}>/</button>

        <button onClick={() => handleInput("7")} className={buttonClass}>7</button>
        <button onClick={() => handleInput("8")} className={buttonClass}>8</button>
        <button onClick={() => handleInput("9")} className={buttonClass}>9</button>
        <button onClick={() => handleInput("*")} className={operatorClass}>*</button>

        <button onClick={() => handleInput("4")} className={buttonClass}>4</button>
        <button onClick={() => handleInput("5")} className={buttonClass}>5</button>
        <button onClick={() => handleInput("6")} className={buttonClass}>6</button>
        <button onClick={() => handleInput("-")} className={operatorClass}>-</button>

        <button onClick={() => handleInput("1")} className={buttonClass}>1</button>
        <button onClick={() => handleInput("2")} className={buttonClass}>2</button>
        <button onClick={() => handleInput("3")} className={buttonClass}>3</button>
        <button onClick={() => handleInput("+")} className={operatorClass}>+</button>

        <button onClick={() => handleInput("0")} className={`${buttonClass} col-span-2`}>0</button>
        <button onClick={() => handleInput(".")} className={buttonClass}>.</button>
        <button onClick={calculateResult} className={`${operatorClass} bg-blue-500 hover:bg-blue-400`}>=</button>
      </div>
    </div>
  );
};

const CurrencyConverter = () => {
  const [amount, setAmount] = useState(1);
  const [fromCurrency, setFromCurrency] = useState("USD");
  const [toCurrency, setToCurrency] = useState("EUR");
  const [convertedAmount, setConvertedAmount] = useState(null);
  const [rates, setRates] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchRates = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Using a free API for demonstration. Real apps may need a paid or more robust service.
      const response = await fetch("https://api.exchangerate-api.com/v4/latest/USD");
      if (!response.ok) {
        throw new Error("Failed to fetch exchange rates");
      }
      const data = await response.json();
      setRates(data.rates);
    } catch (err) {
      setError("Error fetching rates: " + err.message);
      console.error("Error fetching currency rates:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRates();
  }, [fetchRates]);

  useEffect(() => {
    if (rates[fromCurrency] && rates[toCurrency] && !isNaN(amount) && amount > 0) {
      const rate = (rates[toCurrency] / rates[fromCurrency]);
      setConvertedAmount((amount * rate).toFixed(2));
    } else {
      setConvertedAmount(null);
    }
  }, [amount, fromCurrency, toCurrency, rates]);

  if (loading) return <div className="text-emerald-300 text-center py-8">Loading exchange rates...</div>;
  if (error) return <div className="text-red-500 text-center py-8">{error}</div>;

  const currencyOptions = Object.keys(rates).sort();

  return (
    <div className="flex flex-col items-center p-8 bg-blue-700 rounded-3xl shadow-2xl max-w-lg mx-auto my-8 border-2 border-emerald-400">
      <h2 className="text-4xl font-extrabold mb-8 text-emerald-200">Currency Converter</h2>

      <div className="w-full flex flex-col space-y-4 mb-6">
        <label className="text-emerald-100 text-lg font-semibold">Amount:</label>
        <input
          type="number"
          value={amount}
          onChange={(e) => setAmount(Number(e.target.value))}
          className="w-full p-3 rounded-lg bg-blue-900 text-white border border-emerald-500 focus:ring-2 focus:ring-emerald-400 focus:border-transparent text-lg"
          placeholder="Enter amount"
        />
        {isNaN(amount) || amount <= 0 ? <p className="text-red-400">Please enter a valid positive amount.</p> : null}
      </div>

      <div className="w-full flex justify-between items-center space-x-4 mb-6">
        <div className="flex flex-col flex-1">
          <label className="text-emerald-100 text-lg font-semibold mb-2">From:</label>
          <select
            value={fromCurrency}
            onChange={(e) => setFromCurrency(e.target.value)}
            className="w-full p-3 rounded-lg bg-blue-900 text-white border border-emerald-500 focus:ring-2 focus:ring-emerald-400 focus:border-transparent text-lg"
          >
            {currencyOptions.map((currency) => (
              <option key={currency} value={currency}>
                {currency}
              </option>
            ))}
          </select>
        </div>

        <span className="text-emerald-300 text-3xl mt-8">↔</span>

        <div className="flex flex-col flex-1">
          <label className="text-emerald-100 text-lg font-semibold mb-2">To:</label>
          <select
            value={toCurrency}
            onChange={(e) => setToCurrency(e.target.value)}
            className="w-full p-3 rounded-lg bg-blue-900 text-white border border-emerald-500 focus:ring-2 focus:ring-emerald-400 focus:border-transparent text-lg"
          >
            {currencyOptions.map((currency) => (
              <option key={currency} value={currency}>
                {currency}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="w-full bg-blue-900 p-5 rounded-2xl shadow-inner border-b-4 border-emerald-500 text-center">
        {convertedAmount !== null && (
          <p className="text-white text-3xl font-semibold">
            {amount} {fromCurrency} = <span className="text-emerald-300">{convertedAmount} {toCurrency}</span>
          </p>
        )}
      </div>
    </div>
  );
};

const StudyHubPage = () => {
  const { currentUserData, updateUserData } = useAuth();
  const [studyData, setStudyData] = useState([]);
  const [selectedDepartment, setSelectedDepartment] = useState(null);
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [selectedTopic, setSelectedTopic] = useState(null);
  const [selectedSubTopic, setSelectedSubTopic] = useState(null);
  const [aiResponse, setAiResponse] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [showSearchResults, setShowSearchResults] = useState(false);

  // NEW: Store currently generated image URL
  const [generatedImageUrl, setGeneratedImageUrl] = useState(null);


  useEffect(() => {
    const fetchStudyData = async () => {
      const departmentsCol = collection(db, "departments");
      const departmentSnap = await getDocs(departmentsCol);
      const fetchedDepartments = await Promise.all(
        departmentSnap.docs.map(async (depDoc) => {
          const depData = { id: depDoc.id, ...depDoc.data(), subjects: [] };
          const subjectsCol = collection(db, "departments", depDoc.id, "subjects");
          const subjectSnap = await getDocs(subjectsCol);
          depData.subjects = await Promise.all(
            subjectSnap.docs.map(async (subDoc) => {
              const subData = { id: subDoc.id, ...subDoc.data(), topics: [] };
              const topicsCol = collection(db, "departments", depDoc.id, "subjects", subDoc.id, "topics");
              const topicSnap = await getDocs(topicsCol);
              subData.topics = await Promise.all(
                topicSnap.docs.map(async (topicDoc) => {
                  const topicData = { id: topicDoc.id, ...topicDoc.data(), subTopics: [] };
                  const subTopicsCol = collection(db, "departments", depDoc.id, "subjects", subDoc.id, "topics", topicDoc.id, "subTopics");
                  const subTopicSnap = await getDocs(subTopicsCol);
                  topicData.subTopics = subTopicSnap.docs.map((stDoc) => ({ id: stDoc.id, ...stDoc.data() }));
                  return topicData;
                })
              );
              return subData;
            })
          );
          return depData;
        })
      );
      setStudyData(fetchedDepartments);
    };
    fetchStudyData();
  }, []);

  useEffect(() => {
    if (searchTerm.trim() === "") {
      setSearchResults([]);
      setShowSearchResults(false);
      return;
    }

    const lowerCaseSearchTerm = searchTerm.toLowerCase();
    const results = [];

    studyData.forEach(department => {
      if (department.name.toLowerCase().includes(lowerCaseSearchTerm)) {
        results.push({ type: 'department', name: department.name, id: department.id, path: [department.id] });
      }
      department.subjects.forEach(subject => {
        if (subject.name.toLowerCase().includes(lowerCaseSearchTerm)) {
          results.push({ type: 'subject', name: subject.name, id: subject.id, path: [department.id, subject.id] });
        }
        subject.topics.forEach(topic => {
          if (topic.name.toLowerCase().includes(lowerCaseSearchTerm)) {
            results.push({ type: 'topic', name: topic.name, id: topic.id, path: [department.id, subject.id, topic.id] });
          }
          topic.subTopics.forEach(subTopic => {
            if (subTopic.name.toLowerCase().includes(lowerCaseSearchTerm)) {
              results.push({ type: 'subTopic', name: subTopic.name, id: subTopic.id, path: [department.id, subject.id, topic.id, subTopic.id] });
            }
          });
        });
      });
    });
    setSearchResults(results);
    setShowSearchResults(true); // Show results when search term is not empty
  }, [searchTerm, studyData]);


  const handleSearchSelect = (result) => {
    // Navigate to the selected item
    setSelectedDepartment(studyData.find(d => d.id === result.path[0]));
    setSelectedSubject(selectedDepartment?.subjects.find(s => s.id === result.path[1]));
    setSelectedTopic(selectedSubject?.topics.find(t => t.id === result.path[2]));
    setSelectedSubTopic(selectedTopic?.subTopics.find(st => st.id === result.path[3]));

    // If it's a sub-topic, ensure the parents are also selected
    if (result.type === 'subTopic') {
      const dep = studyData.find(d => d.id === result.path[0]);
      if (dep) {
        setSelectedDepartment(dep);
        const sub = dep.subjects.find(s => s.id === result.path[1]);
        if (sub) {
          setSelectedSubject(sub);
          const top = sub.topics.find(t => t.id === result.path[2]);
          if (top) {
            setSelectedTopic(top);
            const subT = top.subTopics.find(st => st.id === result.path[3]);
            setSelectedSubTopic(subT);
            // Also, clear AI content for a fresh start when a new sub-topic is selected via search
            setAiResponse("");
            setGeneratedImageUrl(null); // NEW: Clear generated image
          }
        }
      }
    } else if (result.type === 'topic') {
      const dep = studyData.find(d => d.id === result.path[0]);
      if (dep) {
        setSelectedDepartment(dep);
        const sub = dep.subjects.find(s => s.id === result.path[1]);
        if (sub) {
          setSelectedSubject(sub);
          const top = sub.topics.find(t => t.id === result.path[2]);
          setSelectedTopic(top);
          setSelectedSubTopic(null); // Clear subtopic if only topic is selected
          setAiResponse("");
          setGeneratedImageUrl(null); // NEW: Clear generated image
        }
      }
    } else if (result.type === 'subject') {
      const dep = studyData.find(d => d.id === result.path[0]);
      if (dep) {
        setSelectedDepartment(dep);
        const sub = dep.subjects.find(s => s.id === result.path[1]);
        setSelectedSubject(sub);
        setSelectedTopic(null);
        setSelectedSubTopic(null);
        setAiResponse("");
        setGeneratedImageUrl(null); // NEW: Clear generated image
      }
    } else if (result.type === 'department') {
      const dep = studyData.find(d => d.id === result.path[0]);
      setSelectedDepartment(dep);
      setSelectedSubject(null);
      setSelectedTopic(null);
      setSelectedSubTopic(null);
      setAiResponse("");
      setGeneratedImageUrl(null); // NEW: Clear generated image
    }

    setSearchTerm(""); // Clear search term after selection
    setShowSearchResults(false); // Hide search results
  };


  const handleDepartmentSelect = (dep) => {
    setSelectedDepartment(dep);
    setSelectedSubject(null);
    setSelectedTopic(null);
    setSelectedSubTopic(null);
    setAiResponse("");
    setGeneratedImageUrl(null); // NEW: Clear generated image
  };

  const handleSubjectSelect = (sub) => {
    setSelectedSubject(sub);
    setSelectedTopic(null);
    setSelectedSubTopic(null);
    setAiResponse("");
    setGeneratedImageUrl(null); // NEW: Clear generated image
  };

  const handleTopicSelect = (topic) => {
    setSelectedTopic(topic);
    setSelectedSubTopic(null);
    setAiResponse("");
    setGeneratedImageUrl(null); // NEW: Clear generated image
  };

  const handleSubTopicSelect = (subTopic) => {
    setSelectedSubTopic(subTopic);
    setAiResponse("");
    setGeneratedImageUrl(null); // NEW: Clear generated image

    // If sub-topic is completed for the first time, award points
    if (currentUserData && !currentUserData.completedSubTopics.includes(subTopic.id)) {
      updateUserData({
        points: increment(10), // Award 10 points
        completedSubTopics: arrayUnion(subTopic.id)
      });
    }
  };

  const generateAIContent = useCallback(async (type) => {
    if (!model) {
      setAiError("AI service not available. API key might be missing or invalid.");
      return;
    }

    setAiLoading(true);
    setAiError(null);
    setAiResponse("");
    setGeneratedImageUrl(null); // NEW: Clear generated image on new AI request

    let prompt = "";
    if (!selectedSubTopic) {
      setAiError("Please select a sub-topic first.");
      setAiLoading(false);
      return;
    }

    const context = `Department: ${selectedDepartment.name}, Subject: ${selectedSubject.name}, Topic: ${selectedTopic.name}, Sub-topic: ${selectedSubTopic.name}.`;

    if (type === "explanation") {
      prompt = `Provide a detailed explanation of the following sub-topic, suitable for a student: "${selectedSubTopic.name}". Include relevant examples. Ensure the response is well-structured using markdown headings and bullet points. Do not use asterisks (*) for bold/italic, use double underscores (__) for bold and single underscores (_) for italics.`;
    } else if (type === "questions") {
      prompt = `Generate 5 challenging multiple-choice questions with 4 options each, and their correct answers, based on the sub-topic: "${selectedSubTopic.name}". Format the output clearly. Do not use asterisks (*) for bold/italic, use double underscores (__) for bold and single underscores (_) for italics.`;
    } else {
      setAiLoading(false);
      return;
    }

    try {
      const fullPrompt = `${context}\n\n${prompt}`;
      console.log("Sending prompt to AI:", fullPrompt);
      const result = await model.generateContent(fullPrompt);
      const response = await result.response;
      const text = response.text();
      setAiResponse(text);
    } catch (err) {
      setAiError("AI Generation Error: Error fetching AI response. The API key might be invalid or the service may be down.");
      console.error("AI Generation Error:", err);
    } finally {
      setAiLoading(false);
    }
  }, [model, selectedDepartment, selectedSubject, selectedTopic, selectedSubTopic]);

  const handleGenerateExplanation = () => generateAIContent("explanation");
  const handleGenerateQuestions = () => generateAIContent("questions");

  // NEW: Mock Image Generation function (replace with real API call)
  const handleGenerateImage = async () => {
    if (!selectedSubTopic) {
      alert("Please select a sub-topic first to generate an image.");
      return;
    }
    setAiLoading(true);
    setAiError(null);
    setAiResponse(""); // Clear text response if generating image
    setGeneratedImageUrl(null); // Clear previous image

    const imagePrompt = `Visual representation of: "${selectedSubTopic.name}". Focus on key concepts or a relevant diagram/scene.`;
    console.log("Mock Image Prompt:", imagePrompt);

    // In a real application, you would make an API call here to an image generation service (e.g., DALL-E, Midjourney, Stable Diffusion, or Gemini's image model if available and configured).
    // For now, let's simulate a delay and set a placeholder.
    await new Promise(resolve => setTimeout(resolve, 3000)); // Simulate API call delay

    // Placeholder image URL - replace with actual generated image URL
    setGeneratedImageUrl("https://via.placeholder.com/600x400/3498db/ffffff?text=" + encodeURIComponent(selectedSubTopic.name));
    setAiLoading(false);
    alert("Image generation feature is currently mocked. A real image would appear here!"); // User feedback
  };


  return (
    <div className="flex-1 p-8 bg-blue-900 text-emerald-50 overflow-auto">
      <h2 className="text-4xl font-extrabold mb-8 text-emerald-200">Study Hub</h2>

      {/* Search Input */}
      <div className="mb-8 relative max-w-xl mx-auto">
        <input
          type="text"
          placeholder="Search departments, subjects, topics, sub-topics..."
          className="w-full p-4 rounded-xl bg-blue-800 text-white border border-emerald-500 focus:ring-2 focus:ring-emerald-400 focus:border-transparent text-lg shadow-inner"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
        {showSearchResults && searchResults.length > 0 && searchTerm.trim() !== "" && (
          <ul className="absolute z-10 w-full bg-blue-800 border border-emerald-600 rounded-b-xl shadow-lg mt-1 max-h-60 overflow-y-auto">
            {searchResults.map((result, index) => (
              <li
                key={index}
                className="p-3 text-emerald-100 hover:bg-emerald-700 cursor-pointer border-b border-blue-700 last:border-b-0"
                onClick={() => handleSearchSelect(result)}
              >
                <span className="font-semibold text-emerald-300 capitalize">{result.type}:</span> {result.name}
              </li>
            ))}
          </ul>
        )}
        {showSearchResults && searchResults.length === 0 && searchTerm.trim() !== "" && (
          <div className="absolute z-10 w-full bg-blue-800 border border-emerald-600 rounded-b-xl shadow-lg mt-1 p-3 text-emerald-100">
            No results found.
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {/* Departments */}
        <div className="bg-blue-800 p-6 rounded-2xl shadow-xl border border-emerald-500">
          <h3 className="text-2xl font-semibold mb-4 text-emerald-300">Departments</h3>
          <ul className="space-y-2">
            {studyData.length === 0 ? <p className="text-emerald-200">Loading departments...</p> :
              studyData.map((dep) => (
                <li key={dep.id}>
                  <button
                    onClick={() => handleDepartmentSelect(dep)}
                    className={`block w-full text-left py-3 px-4 rounded-lg transition duration-200 ease-in-out
                      ${selectedDepartment?.id === dep.id
                        ? "bg-emerald-600 text-white font-bold shadow-md"
                        : "bg-blue-700 hover:bg-blue-600 text-emerald-100"
                      }`}
                  >
                    {dep.name}
                  </button>
                </li>
              ))}
          </ul>
        </div>

        {/* Subjects */}
        <div className="bg-blue-800 p-6 rounded-2xl shadow-xl border border-emerald-500">
          <h3 className="text-2xl font-semibold mb-4 text-emerald-300">Subjects</h3>
          <ul className="space-y-2">
            {selectedDepartment ? (
              selectedDepartment.subjects.map((sub) => (
                <li key={sub.id}>
                  <button
                    onClick={() => handleSubjectSelect(sub)}
                    className={`block w-full text-left py-3 px-4 rounded-lg transition duration-200 ease-in-out
                      ${selectedSubject?.id === sub.id
                        ? "bg-emerald-600 text-white font-bold shadow-md"
                        : "bg-blue-700 hover:bg-blue-600 text-emerald-100"
                      }`}
                  >
                    {sub.name}
                  </button>
                </li>
              ))
            ) : (
              <p className="text-emerald-200">Select a department</p>
            )}
          </ul>
        </div>

        {/* Topics */}
        <div className="bg-blue-800 p-6 rounded-2xl shadow-xl border border-emerald-500">
          <h3 className="text-2xl font-semibold mb-4 text-emerald-300">Topics</h3>
          <ul className="space-y-2">
            {selectedSubject ? (
              selectedSubject.topics.map((topic) => (
                <li key={topic.id}>
                  <button
                    onClick={() => handleTopicSelect(topic)}
                    className={`block w-full text-left py-3 px-4 rounded-lg transition duration-200 ease-in-out
                      ${selectedTopic?.id === topic.id
                        ? "bg-emerald-600 text-white font-bold shadow-md"
                        : "bg-blue-700 hover:bg-blue-600 text-emerald-100"
                      }`}
                  >
                    {topic.name}
                  </button>
                </li>
              ))
            ) : (
              <p className="text-emerald-200">Select a subject</p>
            )}
          </ul>
        </div>

        {/* Sub-Topics */}
        <div className="bg-blue-800 p-6 rounded-2xl shadow-xl border border-emerald-500">
          <h3 className="text-2xl font-semibold mb-4 text-emerald-300">Sub-Topics</h3>
          <ul className="space-y-2">
            {selectedTopic ? (
              selectedTopic.subTopics.map((subTopic) => (
                <li key={subTopic.id}>
                  <button
                    onClick={() => handleSubTopicSelect(subTopic)}
                    className={`block w-full text-left py-3 px-4 rounded-lg transition duration-200 ease-in-out
                      ${selectedSubTopic?.id === subTopic.id
                        ? "bg-emerald-600 text-white font-bold shadow-md"
                        : "bg-blue-700 hover:bg-blue-600 text-emerald-100"
                      }`}
                  >
                    {subTopic.name}
                    {currentUserData?.completedSubTopics.includes(subTopic.id) && (
                      <span className="ml-2 text-sm bg-emerald-700 px-2 py-1 rounded-full text-white">Completed</span>
                    )}
                  </button>
                </li>
              ))
            ) : (
              <p className="text-emerald-200">Select a topic</p>
            )}
          </ul>
        </div>
      </div>

      {selectedSubTopic && (
        <div className="bg-blue-800 p-8 rounded-2xl shadow-2xl border-2 border-emerald-400 mb-8">
          <h3 className="text-3xl font-extrabold mb-6 text-emerald-300">
            Selected Sub-Topic: {selectedSubTopic.name}
          </h3>
          <div className="flex flex-col sm:flex-row gap-4 mb-6">
            <button
              onClick={handleGenerateExplanation}
              className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-6 rounded-full transition duration-300 ease-in-out transform hover:scale-105"
              disabled={aiLoading || !model}
            >
              Expand & Explain with AI
            </button>
            <button
              onClick={handleGenerateQuestions}
              className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-6 rounded-full transition duration-300 ease-in-out transform hover:scale-105"
              disabled={aiLoading || !model}
            >
              Generate Practice Questions
            </button>
            {/* NEW: Image generation button */}
            <button
              onClick={handleGenerateImage}
              className="flex-1 bg-blue-500 hover:bg-blue-600 text-white font-bold py-3 px-6 rounded-full transition duration-300 ease-in-out transform hover:scale-105"
              disabled={aiLoading} // Disable if any AI operation is ongoing
            >
              Generate Image for Topic
            </button>
          </div>

          {aiLoading && <AILoadingSpinner />}
          {aiError && <div className="text-red-400 text-center py-4">{aiError}</div>}

          {aiResponse && (
            <div className="mt-8 p-6 bg-blue-900 rounded-xl shadow-inner border-b-4 border-emerald-500">
              <h4 className="text-2xl font-semibold mb-4 text-emerald-300">AI Response:</h4>
              <MarkdownRenderer content={aiResponse} />
            </div>
          )}

          {/* NEW: Display generated image */}
          {generatedImageUrl && (
            <div className="mt-8 p-6 bg-blue-900 rounded-xl shadow-inner border-b-4 border-emerald-500 flex justify-center items-center">
              <h4 className="text-2xl font-semibold mb-4 text-emerald-300 w-full text-center">Generated Image:</h4>
              <img src={generatedImageUrl} alt={`AI generated visual for ${selectedSubTopic.name}`} className="max-w-full h-auto rounded-lg shadow-md mt-4" />
            </div>
          )}

          {/* Display FAQs if available */}
          {selectedSubTopic.faqs && selectedSubTopic.faqs.length > 0 && (
            <div className="mt-8 p-6 bg-blue-900 rounded-xl shadow-inner border-b-4 border-emerald-500">
              <h4 className="text-2xl font-semibold mb-4 text-emerald-300">FAQs:</h4>
              <ul className="space-y-4">
                {selectedSubTopic.faqs.map((faq, index) => (
                  <li key={index} className="text-emerald-100">
                    <p className="font-semibold text-emerald-300">Q: {faq.question}</p>
                    <p className="mt-1">A: {faq.answer}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(!selectedSubTopic.faqs || selectedSubTopic.faqs.length === 0) && (
            <div className="mt-4 text-emerald-200">FAQs: N/A (Add it to Firestore!)</div>
          )}
        </div>
      )}
    </div>
  );
};

const AuthPage = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const { signup, login } = useAuth();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (isLogin) {
        await login(email, password);
      } else {
        await signup(email, password);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-blue-950">
      <div className="bg-blue-800 p-10 rounded-3xl shadow-2xl w-full max-w-md border-2 border-emerald-400">
        <h2 className="text-4xl font-extrabold text-center mb-8 text-emerald-200">
          {isLogin ? "Login" : "Sign Up"}
        </h2>
        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label className="block text-emerald-100 text-lg font-semibold mb-2" htmlFor="email">
              Email
            </label>
            <input
              type="email"
              id="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full p-4 rounded-lg bg-blue-900 text-white border border-emerald-500 focus:ring-2 focus:ring-emerald-400 focus:border-transparent text-lg"
              placeholder="Enter your email"
              required
            />
          </div>
          <div>
            <label className="block text-emerald-100 text-lg font-semibold mb-2" htmlFor="password">
              Password
            </label>
            <input
              type="password"
              id="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full p-4 rounded-lg bg-blue-900 text-white border border-emerald-500 focus:ring-2 focus:ring-emerald-400 focus:border-transparent text-lg"
              placeholder="Enter your password"
              required
            />
          </div>
          {error && <p className="text-red-400 text-center">{error}</p>}
          <button
            type="submit"
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-4 rounded-full text-xl transition duration-300 ease-in-out transform hover:scale-105"
            disabled={loading}
          >
            {loading ? "Loading..." : (isLogin ? "Login" : "Sign Up")}
          </button>
        </form>
        <p className="mt-8 text-center text-emerald-200 text-lg">
          {isLogin ? "Don't have an account? " : "Already have an account? "}
          <button
            onClick={() => setIsLogin(!isLogin)}
            className="text-emerald-400 hover:underline font-semibold"
          >
            {isLogin ? "Sign Up" : "Login"}
          </button>
        </p>
      </div>
    </div>
  );
};

const DashboardPage = () => {
  const { currentUserData } = useAuth();

  return (
    <div className="flex-1 p-8 bg-blue-900 text-emerald-50 overflow-auto">
      <h2 className="text-4xl font-extrabold mb-8 text-emerald-200">Dashboard</h2>
      {currentUserData && (
        <div className="bg-blue-800 p-6 rounded-2xl shadow-xl border border-emerald-500 mb-8">
          <p className="text-2xl mb-2 text-emerald-300">Welcome, <span className="font-semibold">{currentUserData.email.split("@")[0]}</span>!</p>
          <p className="text-xl">Your current points: <span className="font-bold text-emerald-400">{currentUserData.points}</span></p>
          <p className="text-lg mt-2 text-emerald-200">Keep learning to earn more points!</p>
        </div>
      )}

      {/* NEW: Ad Container */}
      <div className="mt-12 p-4 bg-blue-800 rounded-xl shadow-inner border border-emerald-600 text-center">
        <h3 className="text-emerald-300 text-xl mb-4">Advertisement</h3>
        <div id="container-4748ca7722a637c88d951af103ec38a0" className="flex justify-center">
          {/* Ad content will be injected here */}
        </div>
        <p className="text-sm text-emerald-200 mt-4">Support our app by viewing ads.</p>
      </div>
    </div>
  );
};


function App() {
  const { currentUser, loadingAuth, logout } = useAuth();
  const [currentPage, setCurrentPage] = useState("dashboard");

  const handleLogout = useCallback(() => {
    if (window.confirm("Are you sure you want to log out?")) {
      logout();
      setCurrentPage("dashboard"); // Reset page on logout
    }
  }, [logout]);

  const handleNavigate = useCallback((page) => {
    setCurrentPage(page);
  }, []);

  if (loadingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-blue-950 text-emerald-300 text-2xl">
        Loading authentication...
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-blue-950 text-white flex flex-col"> {/* Overall background color */}
      {!currentUser ? (
        <AuthPage />
      ) : (
        <>
          <Header onLogout={handleLogout} />
          <div className="flex flex-1">
            <Sidebar onNavigate={handleNavigate} currentPage={currentPage} />
            <main className="flex-1 overflow-auto">
              {currentPage === "dashboard" && <DashboardPage />}
              {currentPage === "calculator" && <Calculator />}
              {currentPage === "currency" && <CurrencyConverter />}
              {currentPage === "study" && <StudyHubPage />}
            </main>
          </div>
        </>
      )}
    </div>
  );
}

export default function AppWrapper() {
  return (
    <AuthProvider>
      <App />
    </AuthProvider>
  );
}lllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllllll
