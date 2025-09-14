import React, { useState, useEffect, useContext } from "react";
import { evaluate } from "mathjs";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { initializeApp } from "firebase/app";
import {
  getFirestore,
  collection,
  getDocs,
  doc, // NEW
  setDoc, // NEW
  getDoc, // NEW
  updateDoc, // NEW
} from "firebase/firestore";
import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from "firebase/auth";

// --- AI Setup ---
const API_KEY = "AIzaSyAZ1kIK69YA9DKlsMS8h0ayI3ZPjDOWln8"; // Your Gemini API Key
const genAI = API_KEY ? new GoogleGenerativeAI(API_KEY) : null;
const model = genAI
  ? genAI.getGenerativeModel({ model: "gemini-1.5-flash" })
  : null;

// --- Firebase Configuration ---
// Make sure these are YOUR actual Firebase project details!
const firebaseConfig = {
  apiKey: "AIzaSyBZZ0oZo0v9Lyle1SuGJeWnOACGmkZ1EWs",
  authDomain: "spelling-bee-platform.firebaseapp.com",
  projectId: "spelling-bee-platform",
  storageBucket: "spelling-bee-platform.firebasestorage.app",
  messagingSenderId: "432716698738",
  appId: "1:432716698738:web:df9eceaa870f831eeb", // Ensure your actual appId is here
};

// Initialize Firebase App
const app = initializeApp(firebaseConfig);
// Initialize Firestore Database
const db = getFirestore(app);
// Initialize Firebase Authentication
const auth = getAuth(app);

// --- Auth Context ---
const AuthContext = React.createContext();

const AuthProvider = ({ children }) => {
  const [currentUser, setCurrentUser] = useState(null);
  const [currentUserData, setCurrentUserData] = useState(null); // NEW: To store Firestore user data
  const [loadingAuth, setLoadingAuth] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      // MODIFIED: async function
      setCurrentUser(user);
      if (user) {
        // NEW: Fetch user data from Firestore
        const userDocRef = doc(db, "users", user.uid);
        const userDocSnap = await getDoc(userDocRef);
        if (userDocSnap.exists()) {
          setCurrentUserData(userDocSnap.data());
        } else {
          // NEW: If user just signed up and no doc exists, create one
          const initialUserData = {
            email: user.email,
            points: 0,
            lastActive: new Date(),
            completedSubTopics: [],
            quizzes: {},
          };
          await setDoc(userDocRef, initialUserData);
          setCurrentUserData(initialUserData);
        }
      } else {
        setCurrentUserData(null); // Clear user data on logout
      }
      setLoadingAuth(false);
    });
    return unsubscribe;
  }, []);

  // NEW: Function to update user data in Firestore
  const updateUserData = async (dataToUpdate) => {
    if (currentUser) {
      const userDocRef = doc(db, "users", currentUser.uid);
      await updateDoc(userDocRef, dataToUpdate);
      setCurrentUserData((prevData) => ({ ...prevData, ...dataToUpdate })); // Optimistic update
    }
  };

  const signup = async (email, password) => {
    // MODIFIED: async function
    const userCredential = await createUserWithEmailAndPassword(
      auth,
      email,
      password
    );
    // NEW: Create user document in Firestore immediately after signup
    const user = userCredential.user;
    const initialUserData = {
      email: user.email,
      points: 0,
      lastActive: new Date(),
      completedSubTopics: [],
      quizzes: {},
    };
    await setDoc(doc(db, "users", user.uid), initialUserData);
    setCurrentUserData(initialUserData);
    return userCredential;
  };

  const login = (email, password) => {
    return signInWithEmailAndPassword(auth, email, password);
  };

  const logout = async () => {
    // MODIFIED: async function
    await signOut(auth);
    setCurrentUserData(null); // NEW: Clear user data on logout
  };

  const value = {
    currentUser,
    currentUserData, // NEW: Provide currentUserData
    signup,
    login,
    logout,
    loadingAuth,
    updateUserData, // NEW: Provide updateUserData function
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// --- Helper Components ---
const AILoadingSpinner = () => (
  <div className="flex justify-center items-center p-4">
    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-700"></div>
  </div>
);

const MarkdownRenderer = ({ text }) => {
  const lines = text.split("\n").filter((line) => line.trim() !== "");
  return (
    <div className="prose max-w-none text-left">
      {lines.map((line, index) => {
        line = line
          .replace(/^\*+\s*/, "")
          .replace(/\*+$/, "")
          .trim();
        if (line.startsWith("### "))
          return (
            <h3 key={index} className="text-lg font-bold mt-3 text-gray-800">
              {line.substring(4)}
            </h3>
          );
        if (line.startsWith("## "))
          return (
            <h2 key={index} className="text-xl font-bold mt-4 text-gray-900">
              {line.substring(3)}
            </h2>
          );
        if (line.startsWith("# "))
          return (
            <h1 key={index} className="text-2xl font-bold mt-4 text-black">
              {line.substring(2)}
            </h1>
          );
        if (line.startsWith("- "))
          return (
            <li key={index} className="ml-5 list-disc">
              {line.substring(2)}
            </li>
          );
        if (line.includes("[DIAGRAM:") || line.includes("[CHART:"))
          return (
            <p
              key={index}
              className="text-sm text-indigo-600 bg-indigo-50 p-2 rounded mt-2 font-semibold"
            >
              {line}
            </p>
          );
        if (line.trim().endsWith(":"))
          return (
            <p key={index} className="font-bold mt-2">
              {line}
            </p>
          );
        return (
          <p key={index} className="my-1">
            {line}
          </p>
        );
      })}
    </div>
  );
};

// --- Calculator and Currency Components (Slick Design) ---
const Button = ({ children, onClick, className = "" }) => (
  <button
    onClick={onClick}
    className={`flex items-center justify-center text-2xl font-semibold rounded-2xl shadow-md active:shadow-inner transition-all duration-150 p-4 ${className}`}
  >
    {children}
  </button>
);

const Calculator = () => {
  const [input, setInput] = useState("0");
  const [history, setHistory] = useState("");
  const handleInput = (val) => {
    if (input === "0" || input === "Error") setInput(val);
    else setInput(input + val);
  };
  const clearInput = () => {
    setInput("0");
    setHistory("");
  };
  const backspace = () => {
    if (input === "Error") clearInput();
    else setInput(input.length > 1 ? input.slice(0, -1) : "0");
  };
  const calculateResult = () => {
    if (input === "Error" || !input) return;
    try {
      const result = evaluate(input.replace(/×/g, "*").replace(/÷/g, "/"));
      setHistory(input + " =");
      setInput(String(result));
    } catch (error) {
      setInput("Error");
    }
  };

  return (
    <>
      <div className="p-4 mb-4 text-right text-white bg-gray-800 rounded-lg">
        <p className="h-7 text-lg text-gray-400 truncate">{history || " "}</p>
        <p className="h-14 text-5xl font-bold truncate">{input}</p>
      </div>
      <div className="grid grid-cols-4 gap-3">
        <Button onClick={clearInput} className="bg-red-200 text-red-700">
          AC
        </Button>
        <Button onClick={backspace} className="bg-gray-200 text-gray-800">
          C
        </Button>
        <Button
          onClick={() => handleInput("%")}
          className="bg-gray-200 text-gray-800"
        >
          %
        </Button>
        <Button
          onClick={() => handleInput("÷")}
          className="bg-indigo-500 text-white"
        >
          ÷
        </Button>
        <Button
          onClick={() => handleInput("7")}
          className="bg-white text-gray-800"
        >
          7
        </Button>
        <Button
          onClick={() => handleInput("8")}
          className="bg-white text-gray-800"
        >
          8
        </Button>
        <Button
          onClick={() => handleInput("9")}
          className="bg-white text-gray-800"
        >
          9
        </Button>
        <Button
          onClick={() => handleInput("×")}
          className="bg-indigo-500 text-white"
        >
          ×
        </Button>
        <Button
          onClick={() => handleInput("4")}
          className="bg-white text-gray-800"
        >
          4
        </Button>
        <Button
          onClick={() => handleInput("5")}
          className="bg-white text-gray-800"
        >
          5
        </Button>
        <Button
          onClick={() => handleInput("6")}
          className="bg-white text-gray-800"
        >
          6
        </Button>
        <Button
          onClick={() => handleInput("-")}
          className="bg-indigo-500 text-white"
        >
          -
        </Button>
        <Button
          onClick={() => handleInput("1")}
          className="bg-white text-gray-800"
        >
          1
        </Button>
        <Button
          onClick={() => handleInput("2")}
          className="bg-white text-gray-800"
        >
          2
        </Button>
        <Button
          onClick={() => handleInput("3")}
          className="bg-white text-gray-800"
        >
          3
        </Button>
        <Button
          onClick={() => handleInput("+")}
          className="bg-indigo-500 text-white"
        >
          +
        </Button>
        <Button
          onClick={() => handleInput("0")}
          className="bg-white text-gray-800 col-span-2"
        >
          0
        </Button>
        <Button
          onClick={() => handleInput(".")}
          className="bg-white text-gray-800"
        >
          .
        </Button>
        <Button onClick={calculateResult} className="bg-green-500 text-white">
          =
        </Button>
      </div>
    </>
  );
};

const CurrencyConverter = () => {
  const [rates, setRates] = useState({});
  const [amount, setAmount] = useState("1");
  const [toCurrency, setToCurrency] = useState("NGN");
  const [result, setResult] = useState("");

  useEffect(() => {
    fetch("https://open.er-api.com/v6/latest/USD")
      .then((response) => response.json())
      .then((data) => {
        setRates(data.rates);
      })
      .catch((error) => console.error("Error fetching rates:", error));
  }, []);

  const handleConvert = () => {
    if (isNaN(amount) || amount === "") {
      setResult("Invalid Amount");
      return;
    }
    const rate = rates[toCurrency];
    if (rate) {
      const convertedAmount = parseFloat(amount) * rate;
      setResult(
        `${parseFloat(
          amount
        ).toLocaleString()} USD = ${convertedAmount.toLocaleString(undefined, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        })} ${toCurrency}`
      );
    }
  };

  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold text-center text-gray-700">
        Live Rates (from USD)
      </h2>
      <div>
        <label className="text-sm font-medium text-gray-600">Amount</label>
        <input
          type="number"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="w-full p-2 mt-1 text-2xl border-2 border-gray-300 rounded-lg"
        />
      </div>
      <div>
        <label className="text-sm font-medium text-gray-600">Convert To</label>
        <select
          value={toCurrency}
          onChange={(e) => setToCurrency(e.target.value)}
          className="w-full p-2 mt-1 bg-gray-200 rounded-lg"
        >
          {Object.keys(rates)
            .sort()
            .map((currency) => (
              <option key={currency} value={currency}>
                {currency}
              </option>
            ))}
        </select>
      </div>
      <button
        onClick={handleConvert}
        className="w-full py-3 text-xl font-bold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
      >
        Convert
      </button>
      {result && (
        <p className="p-4 text-center font-bold bg-gray-800 text-white rounded-lg">
          {result}
        </p>
      )}
    </div>
  );
};

const CalculatorPage = () => {
  const [mode, setMode] = useState("calculator");
  const activeBtn = "bg-indigo-600 text-white shadow-inner";
  const inactiveBtn = "bg-white text-gray-700";
  return (
    <div className="p-4 max-w-md mx-auto">
      <div className="flex justify-center p-1 mb-4 bg-gray-200 rounded-full">
        <button
          onClick={() => setMode("calculator")}
          className={`w-1/2 p-2 font-bold rounded-full transition-all ${
            mode === "calculator" ? activeBtn : inactiveBtn
          }`}
        >
          Calculator
        </button>
        <button
          onClick={() => setMode("currency")}
          className={`w-1/2 p-2 font-bold rounded-full transition-all ${
            mode === "currency" ? activeBtn : inactiveBtn
          }`}
        >
          Currency
        </button>
      </div>
      <div className="bg-gray-100 p-4 rounded-2xl shadow-lg from-indigo-50 to-blue-100 bg-gradient-to-br">
        {mode === "calculator" ? <Calculator /> : <CurrencyConverter />}
      </div>
    </div>
  );
};

// --- Full AI-Powered Study Hub ---
const StudyHubPage = () => {
  const { currentUser, currentUserData, updateUserData } =
    useContext(AuthContext); // NEW: Get updateUserData
  const [selectedDept, setSelectedDept] = useState(null);
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [selectedTopic, setSelectedTopic] = useState(null);
  const [selectedSubTopic, setSelectedSubTopic] = useState(null);
  const [aiExplanation, setAiExplanation] = useState("");
  const [examQuestions, setExamQuestions] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [studyData, setStudyData] = useState({});
  const [isDataLoading, setIsDataLoading] = useState(true);

  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [aiImageUrl, setAiImageUrl] = useState("");

  useEffect(() => {
    const fetchStudyData = async () => {
      setIsDataLoading(true);
      try {
        const departmentsCollection = collection(db, "departments");
        const departmentSnapshot = await getDocs(departmentsCollection);

        const fetchedData = {};
        for (const doc of departmentSnapshot.docs) {
          const deptId = doc.id;
          const deptData = doc.data();
          fetchedData[deptId] = { ...deptData, subjects: [] };

          const subjectsCollection = collection(
            db,
            `departments/${deptId}/subjects`
          );
          const subjectSnapshot = await getDocs(subjectsCollection);
          for (const subDoc of subjectSnapshot.docs) {
            const subjectId = subDoc.id;
            const subjectData = subDoc.data();
            const newSubject = { name: subjectId, topics: [] };
            fetchedData[deptId].subjects.push(newSubject);

            const topicsCollection = collection(
              db,
              `departments/${deptId}/subjects/${subjectId}/topics`
            );
            const topicSnapshot = await getDocs(topicsCollection);
            for (const topicDoc of topicSnapshot.docs) {
              const topicId = topicDoc.id;
              const topicData = topicDoc.data();
              const newTopic = {
                name: topicId,
                subTopics: topicData.subTopics || [],
              };
              newSubject.topics.push(newTopic);
            }
          }
        }
        setStudyData(fetchedData);
      } catch (error) {
        console.error("Error fetching study data from Firestore:", error);
      } finally {
        setIsDataLoading(false);
      }
    };

    fetchStudyData();
  }, []);

  const handleTopicSelect = (topic) => {
    setSelectedTopic(topic);
    setSelectedSubTopic(null);
    setAiImageUrl("");
  };

  const handleSubTopicSelect = (subTopicObj) => {
    setSelectedSubTopic(subTopicObj);
    setAiExplanation("");
    setExamQuestions("");
    setAiImageUrl("");
  };

  const generateAIContent = async (prompt, type) => {
    if (!model) {
      const message = "AI Key not configured or model not available.";
      if (type === "explanation") setAiExplanation(message);
      else setExamQuestions(message);
      return;
    }
    setIsLoading(true);
    if (type === "explanation") setAiExplanation("");
    else setExamQuestions("");

    try {
      const result = await model.generateContent(prompt);
      const text = result.response.text();
      if (type === "explanation") {
        setAiExplanation(text);
        // NEW: Award points for reading explanation
        if (currentUser && currentUserData && selectedSubTopic) {
          const topicPath = `${selectedDept}/${selectedSubject.name}/${selectedTopic.name}/${selectedSubTopic.name}`;
          if (!currentUserData.completedSubTopics.includes(topicPath)) {
            await updateUserData({
              points: (currentUserData.points || 0) + 10, // Award 10 points
              completedSubTopics: [
                ...currentUserData.completedSubTopics,
                topicPath,
              ],
              lastActive: new Date(),
            });
            alert(
              `You earned 10 points for studying ${
                selectedSubTopic.name
              }! Total: ${currentUserData.points + 10}`
            ); // Simple feedback
          }
        }
      } else {
        setExamQuestions(text);
      }
    } catch (error) {
      console.error("AI Generation Error:", error);
      const message =
        "Error fetching AI response. The API key might be invalid or the service may be down.";
      if (type === "explanation") setAiExplanation(message);
      else setExamQuestions(message);
    }
    setIsLoading(false);
  };

  const handleGenerateExplanation = () => {
    if (!selectedSubTopic) return;
    const prompt = `Based on this key idea: "${
      selectedSubTopic.note || ""
    }", provide a detailed explanation for the topic "${
      selectedSubTopic.name
    }". Use markdown formatting with clear headings (##) and subheadings (###). Do not use asterisks. Suggest simple charts or diagrams where helpful, like: [DIAGRAM: A chart showing X vs Y].`;
    generateAIContent(prompt, "explanation");
  };

  const handleGenerateQuestions = (examType) => {
    if (!selectedSubTopic) return;
    const prompt = `Generate 5 multiple-choice practice questions with their answers at the very end for the sub-topic "${selectedSubTopic.name}" in the style of the ${examType} exam.`;
    generateAIContent(prompt, "questions");
  };

  // Placeholder for image generation (as discussed, direct API integration is tricky in CodeSandbox)
  const handleGenerateImage = async () => {
    if (!selectedSubTopic) {
      setAiExplanation("Please select a sub-topic first.");
      return;
    }

    setIsLoading(true);
    setAiImageUrl(""); // Clear any previous image
    setAiExplanation(
      "Generating image... (placeholder visual). I will provide the actual image URL in our chat."
    );

    try {
      const promptText = `Educational illustration for: "${selectedSubTopic.name}". Key concept: "${selectedSubTopic.note}".`;

      // Set a temporary placeholder image
      setAiImageUrl(
        "https://via.placeholder.com/512x512?text=Generating+Image..."
      );

      // Log the prompt so I can use it to generate the image in chat
      console.log("Image generation prompt for AI:", promptText);

      // You will manually update aiImageUrl with the actual URL I provide in the chat
      // after clicking this button.
    } catch (error) {
      console.error("Image generation error:", error);
      setAiExplanation("Error generating image. Check console for details.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSearch = (term) => {
    setSearchTerm(term);
    if (term.trim() === "") {
      setSearchResults([]);
      return;
    }

    const lowerCaseTerm = term.toLowerCase();
    const results = [];

    Object.keys(studyData).forEach((deptId) => {
      const dept = studyData[deptId];
      if (dept.name.toLowerCase().includes(lowerCaseTerm)) {
        results.push({
          type: "department",
          name: dept.name,
          id: deptId,
          path: [dept.name],
          deptId: deptId,
        });
      }

      dept.subjects.forEach((subject) => {
        if (subject.name.toLowerCase().includes(lowerCaseTerm)) {
          results.push({
            type: "subject",
            name: subject.name,
            deptId: deptId,
            path: [dept.name, subject.name],
            subjectName: subject.name,
          });
        }

        subject.topics.forEach((topic) => {
          if (topic.name.toLowerCase().includes(lowerCaseTerm)) {
            results.push({
              type: "topic",
              name: topic.name,
              deptId: deptId,
              subjectName: subject.name,
              path: [dept.name, subject.name, topic.name],
              topicName: topic.name,
            });
          }

          topic.subTopics.forEach((subTopic) => {
            if (subTopic.name.toLowerCase().includes(lowerCaseTerm)) {
              results.push({
                type: "subTopic",
                name: subTopic.name,
                deptId: deptId,
                subjectName: subject.name,
                topicName: topic.name,
                data: subTopic,
                path: [dept.name, subject.name, topic.name, subTopic.name],
              });
            }
          });
        });
      });
    });
    setSearchResults(results);
  };

  if (isDataLoading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <AILoadingSpinner />{" "}
        <p className="ml-2 text-xl text-gray-700">Loading study data...</p>
      </div>
    );
  }

  if (Object.keys(studyData).length === 0 && !isDataLoading) {
    return (
      <div className="p-4 max-w-4xl mx-auto text-center text-gray-700">
        <p className="text-xl">
          No study data found. Please add content to your Firestore database!
        </p>
        <p className="text-md mt-2">
          Go to Firebase Console &gt; Firestore Database &gt; Start Collection
        </p>
      </div>
    );
  }

  if (!selectedDept) {
    return (
      <div className="p-4 max-w-4xl mx-auto text-center">
        <div className="mb-6">
          <input
            type="text"
            placeholder="Search for departments, subjects, or topics..."
            className="w-full p-4 border border-gray-300 rounded-lg shadow-sm text-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition"
            value={searchTerm}
            onChange={(e) => handleSearch(e.target.value)}
          />
        </div>
        {searchTerm && searchResults.length === 0 && (
          <p className="text-xl text-gray-600 mt-4">
            No results found for "{searchTerm}"
          </p>
        )}
        {searchTerm && searchResults.length > 0 && (
          <div className="text-left mt-4">
            <h2 className="text-2xl font-bold mb-4 text-gray-800">
              Search Results
            </h2>
            <div className="flex flex-col space-y-3">
              {searchResults.map((result, index) => (
                <button
                  key={index}
                  onClick={() => {
                    setSelectedDept(result.deptId);

                    let currentSubject = null;
                    if (result.subjectName) {
                      const deptObj = studyData[result.deptId];
                      currentSubject = deptObj?.subjects.find(
                        (s) => s.name === result.subjectName
                      );
                      setSelectedSubject(currentSubject || null);
                    } else {
                      setSelectedSubject(null);
                    }

                    let currentTopic = null;
                    if (result.topicName && currentSubject) {
                      currentTopic = currentSubject.topics.find(
                        (t) => t.name === result.topicName
                      );
                      setSelectedTopic(currentTopic || null);
                    } else {
                      setSelectedTopic(null);
                    }

                    if (result.type === "subTopic") {
                      setSelectedSubTopic(result.data);
                    } else {
                      setSelectedSubTopic(null);
                    }

                    setSearchTerm("");
                    setSearchResults([]);
                  }}
                  className="w-full p-4 bg-white text-gray-800 text-left font-semibold rounded-lg shadow hover:bg-gray-50 transition flex justify-between items-center"
                >
                  <div>
                    <p className="text-xl">
                      {result.name}{" "}
                      <span className="text-sm font-normal text-indigo-600">
                        ({result.type})
                      </span>
                    </p>
                    <p className="text-sm text-gray-500">
                      {result.path.join(" → ")}
                    </p>
                  </div>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-5 w-5 text-gray-400"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path
                      fillRule="evenodd"
                      d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z"
                      clipRule="evenodd"
                    />
                  </svg>
                </button>
              ))}
            </div>
          </div>
        )}
        {!searchTerm && (
          <>
            <h1 className="text-4xl font-extrabold mb-6 text-gray-800">
              Select a Department
            </h1>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {Object.keys(studyData).map((dept) => (
                <button
                  key={dept}
                  onClick={() => setSelectedDept(dept)}
                  className={`p-10 text-white font-bold text-3xl rounded-xl shadow-lg hover:scale-105 transition-transform ${studyData[dept].color}`}
                >
                  {studyData[dept].name}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    );
  }
  if (!selectedSubject) {
    return (
      <div className="p-4 max-w-4xl mx-auto">
        <button
          onClick={() => setSelectedDept(null)}
          className="mb-4 text-indigo-600 font-semibold"
        >
          ← Back to Departments
        </button>
        <h1 className="text-3xl font-bold mb-4">
          {studyData[selectedDept]?.name || selectedDept} Subjects
        </h1>
        <div className="flex flex-col space-y-3">
          {studyData[selectedDept]?.subjects.map((subject) => (
            <button
              key={subject.name}
              onClick={() => setSelectedSubject(subject)}
              className="w-full p-5 bg-white text-gray-800 text-left text-xl font-semibold rounded-lg shadow hover:bg-gray-50 transition"
            >
              {subject.name}
            </button>
          ))}
        </div>
      </div>
    );
  }
  if (!selectedTopic) {
    return (
      <div className="p-4 max-w-4xl mx-auto">
        <button
          onClick={() => setSelectedSubject(null)}
          className="mb-4 text-indigo-600 font-semibold"
        >
          ← Back to Subjects
        </button>
        <h1 className="text-3xl font-bold mb-4">
          {selectedSubject.name} Topics
        </h1>
        <div className="flex flex-col space-y-2">
          {(selectedSubject.topics || []).map((topic) => (
            <button
              key={topic.name}
              onClick={() => handleTopicSelect(topic)}
              className="w-full p-4 bg-white text-gray-800 text-left font-semibold rounded-lg shadow hover:bg-gray-50 transition"
            >
              {topic.name}
            </button>
          ))}
        </div>
      </div>
    );
  }
  if (!selectedSubTopic) {
    return (
      <div className="p-4 max-w-4xl mx-auto">
        <button
          onClick={() => setSelectedTopic(null)}
          className="mb-4 text-indigo-600 font-semibold"
        >
          ← Back to {selectedTopic.name} Topics
        </button>
        <h1 className="text-3xl font-bold mb-4">{selectedTopic.name}</h1>
        <h2 className="text-xl font-semibold mb-2 text-gray-600">Sub-Topics</h2>
        <div className="flex flex-col space-y-2">
          {(selectedTopic.subTopics || []).map((subTopic, index) => (
            <button
              key={index}
              onClick={() => handleSubTopicSelect(subTopic)}
              className="w-full p-4 bg-white text-gray-800 text-left font-semibold rounded-lg shadow hover:bg-gray-50 transition"
            >
              {subTopic.name}
            </button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="p-4 max-w-4xl mx-auto">
      <button
        onClick={() => setSelectedSubTopic(null)}
        className="mb-4 text-indigo-600 font-semibold"
      >
        ← Back to {selectedTopic.name}
      </button>
      <h1 className="text-3xl font-bold mb-4">{selectedSubTopic.name}</h1>

      <div className="mb-6 bg-white p-6 rounded-lg shadow-md">
        <h2 className="text-2xl font-bold mb-3 text-gray-800">Key Idea</h2>
        <p className="text-gray-700 italic mb-4">
          {selectedSubTopic.note ||
            "No key idea available for this sub-topic yet. Add it to Firestore!"}
        </p>

        <button
          onClick={handleGenerateExplanation}
          disabled={isLoading}
          className="w-full mt-4 py-2 px-4 bg-indigo-600 text-white font-bold rounded-lg hover:bg-indigo-700 disabled:bg-gray-400 transition"
        >
          📖 Expand & Explain with AI
        </button>
        <button
          onClick={handleGenerateImage}
          disabled={isLoading}
          className="w-full mt-2 py-2 px-4 bg-purple-600 text-white font-bold rounded-lg hover:bg-purple-700 disabled:bg-gray-400 transition"
        >
          🖼️ Generate Image for Concept
        </button>

        {isLoading && !aiExplanation && <AILoadingSpinner />}
        {aiExplanation && (
          <div className="mt-4 p-4 bg-gray-50 rounded max-h-96 overflow-y-auto border">
            <MarkdownRenderer text={aiExplanation} />
          </div>
        )}

        {aiImageUrl && (
          <div className="mt-4 p-4 bg-white rounded-lg border shadow-sm">
            <h3 className="text-lg font-semibold mb-2">AI-Generated Image:</h3>
            <img
              src={aiImageUrl}
              alt="AI Generated Concept"
              className="w-full h-auto rounded-lg"
            />
          </div>
        )}
      </div>

      <div className="bg-white p-6 rounded-lg shadow-md">
        <h2 className="text-2xl font-bold mb-3">Past Questions</h2>
        <div className="p-4 bg-gray-50 rounded border text-sm space-y-4">
          <div>
            <h3 className="font-bold text-green-700">JAMB Frequently Asked:</h3>
            {(selectedSubTopic.faqs?.jamb || ["N/A"]).map((q, i) => (
              <p key={i} className="pl-2">
                - {q}
              </p>
            ))}
          </div>
          <div>
            <h3 className="font-bold text-blue-700">WAEC Frequently Asked:</h3>
            {(selectedSubTopic.faqs?.waec || ["N/A"]).map((q, i) => (
              <p key={i} className="pl-2">
                - {q}
              </p>
            ))}
          </div>
        </div>
        <button
          onClick={() => handleGenerateQuestions("JAMB/UTME")}
          disabled={isLoading}
          className="w-full mt-4 py-2 px-4 bg-green-500 text-white font-semibold rounded-lg hover:bg-green-600 disabled:bg-gray-400"
        >
          Get More with AI
        </button>
        {isLoading && !examQuestions && <AILoadingSpinner />}
        {examQuestions && (
          <div className="mt-4 p-4 bg-gray-50 rounded max-h-96 overflow-y-auto border">
            <MarkdownRenderer text={examQuestions} />
          </div>
        )}
      </div>
    </div>
  );
};

// --- About Page ---
const AboutPage = () => {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState(""); // 'success', 'error', ''

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitStatus(""); // Clear previous status

    if (!name || !email || !message) {
      setSubmitStatus("error");
      setIsSubmitting(false);
      return;
    }

    try {
      console.log("Feedback Submitted:", { name, email, message });
      await new Promise((resolve) => setTimeout(resolve, 1500)); // Simulate API delay

      setSubmitStatus("success");
      setName("");
      setEmail("");
      setMessage("");
    } catch (error) {
      console.log("Error submitting feedback:", error);
      setSubmitStatus("error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="p-4 md:p-6 max-w-2xl mx-auto">
      <div className="bg-white p-6 rounded-lg shadow-md text-gray-800 text-center mb-6">
        <img
          src="https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEjXoCNz7_Jd-bB25x9Xkc46l_qJU4PLO_fRpBzyBp7Tdk4P_VWuS3_SO8pDZs9ZzcBDS1PfZLsQy5cP9SFzb3B92K6u4d1n-QJRaYIJHFgunKfr17cElv8PkfLIC85nszcydVMt-tHLE6lAOk7F_kTZ6OxL95BOOjwW42Sbfn70pbf6w/s220/IMG_20240402_154242_243.jpg"
          alt="Michael"
          className="w-32 h-32 rounded-full mx-auto mb-4 border-4 border-indigo-500 shadow-lg"
        />
        <h1 className="text-3xl font-bold text-indigo-700 mb-2">About Me</h1>
        <p className="mb-4">
          Hi, I'm Michael, the creator of this Study App. My goal was to build a
          tool that makes learning and calculation easier and more accessible
          for students everywhere.
        </p>
        <p>
          This app uses AI to provide instant, simplified explanations and
          practice questions, helping you prepare for exams like JAMB, WAEC, and
          GCE. Thank you for using it!
        </p>
      </div>

      <div className="bg-white p-6 rounded-lg shadow-md text-gray-800">
        <h2 className="text-2xl font-bold text-indigo-700 mb-4 text-center">
          Send Us Feedback
        </h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="name"
              className="block text-sm font-medium text-gray-700"
            >
              Name
            </label>
            <input
              type="text"
              id="name"
              className="mt-1 block w-full p-3 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isSubmitting}
            />
          </div>
          <div>
            <label
              htmlFor="email"
              className="block text-sm font-medium text-gray-700"
            >
              Email
            </label>
            <input
              type="email"
              id="email"
              className="mt-1 block w-full p-3 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={isSubmitting}
            />
          </div>
          <div>
            <label
              htmlFor="message"
              className="block text-sm font-medium text-gray-700"
            >
              Message
            </label>
            <textarea
              id="message"
              rows="4"
              className="mt-1 block w-full p-3 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              disabled={isSubmitting}
            ></textarea>
          </div>
          <button
            type="submit"
            className="w-full py-3 px-4 border border-transparent rounded-md shadow-sm text-lg font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition"
            disabled={isSubmitting}
          >
            {isSubmitting ? "Sending..." : "Send Message"}
          </button>

          {submitStatus === "success" && (
            <div className="mt-4 p-3 rounded-md bg-green-100 text-green-700 text-center">
              Thank you for your feedback!
            </div>
          )}
          {submitStatus === "error" && (
            <div className="mt-4 p-3 rounded-md bg-red-100 text-red-700 text-center">
              Failed to send feedback. Please fill all fields.
            </div>
          )}
        </form>
      </div>
    </div>
  );
};

// --- Auth Page (Login/Signup) ---
const AuthPage = ({ setPage }) => {
  const [isLogin, setIsLogin] = useState(true); // true for login, false for signup
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { signup, login, currentUser } = useContext(AuthContext);

  useEffect(() => {
    if (currentUser) {
      setPage("dashboard"); // MODIFIED: Redirect to dashboard after login/signup
    }
  }, [currentUser, setPage]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      if (isLogin) {
        await login(email, password);
      } else {
        await signup(email, password);
      }
      setPage("dashboard"); // MODIFIED: Redirect to dashboard on successful login/signup
    } catch (err) {
      console.error("Auth Error:", err);
      setError(
        err.message || "Failed to authenticate. Please check your credentials."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-4 md:p-6 max-w-md mx-auto min-h-[calc(100vh-80px)] flex items-center justify-center">
      <div className="bg-white p-8 rounded-lg shadow-xl w-full">
        <h2 className="text-3xl font-bold text-indigo-700 mb-6 text-center">
          {isLogin ? "Login" : "Sign Up"}
        </h2>
        {error && (
          <div className="mb-4 p-3 bg-red-100 text-red-700 rounded-md text-center">
            {error}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              className="block text-sm font-medium text-gray-700"
              htmlFor="email"
            >
              Email
            </label>
            <input
              type="email"
              id="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 block w-full p-3 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
              required
              disabled={loading}
            />
          </div>
          <div>
            <label
              className="block text-sm font-medium text-gray-700"
              htmlFor="password"
            >
              Password
            </label>
            <input
              type="password"
              id="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 block w-full p-3 border border-gray-300 rounded-md shadow-sm focus:ring-indigo-500 focus:border-indigo-500"
              required
              disabled={loading}
            />
          </div>
          <button
            type="submit"
            className="w-full py-3 px-4 border border-transparent rounded-md shadow-sm text-lg font-medium text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition"
            disabled={loading}
          >
            {loading
              ? isLogin
                ? "Logging In..."
                : "Signing Up..."
              : isLogin
              ? "Login"
              : "Sign Up"}
          </button>
        </form>
        <div className="mt-6 text-center">
          <button
            onClick={() => setIsLogin(!isLogin)}
            className="text-indigo-600 hover:text-indigo-800 font-medium"
            disabled={loading}
          >
            {isLogin
              ? "Need an account? Sign Up"
              : "Already have an account? Login"}
          </button>
        </div>
      </div>
    </div>
  );
};

// --- Dashboard Page --- NEW COMPONENT
const DashboardPage = ({ setPage }) => {
  const { currentUser, currentUserData, loadingAuth } = useContext(AuthContext);

  if (loadingAuth) {
    return (
      <div className="p-4 md:p-6 max-w-4xl mx-auto text-center text-gray-700">
        <AILoadingSpinner />
        <p>Loading user data...</p>
      </div>
    );
  }

  if (!currentUser) {
    // Should ideally be caught by AppContent, but good for direct access too
    return (
      <div className="p-4 md:p-6 max-w-4xl mx-auto text-center text-gray-700">
        <p className="text-xl">Please log in to view your dashboard.</p>
        <button
          onClick={() => setPage("login")}
          className="mt-4 px-6 py-2 bg-indigo-600 text-white rounded-lg shadow hover:bg-indigo-700"
        >
          Login
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 max-w-4xl mx-auto">
      <h1 className="text-4xl font-extrabold text-indigo-700 mb-6 text-center">
        Welcome, {currentUserData?.email.split("@")[0] || "Scholar"}!
      </h1>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        <div className="bg-white p-6 rounded-lg shadow-lg flex items-center justify-between">
          <div className="text-gray-700">
            <p className="text-xl font-medium">Total Points</p>
            <p className="text-5xl font-bold text-indigo-600">
              {currentUserData?.points ?? 0}
            </p>
          </div>
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-16 w-16 text-yellow-500"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.329 1.176l1.519 4.674c.3.921-.755 1.688-1.539 1.175l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.784.513-1.838-.254-1.539-1.175l1.519-4.674a1 1 0 00-.329-1.176l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.915a1 1 0 00.95-.69l1.519-4.674z"
            />
          </svg>
        </div>
        <div className="bg-white p-6 rounded-lg shadow-lg">
          <p className="text-xl font-medium text-gray-700 mb-2">Activities</p>
          <p className="text-lg text-gray-600">
            Completed Topics: {currentUserData?.completedSubTopics?.length ?? 0}
          </p>
          {/* Add more activity summaries here */}
        </div>
      </div>

      <h2 className="text-2xl font-bold text-gray-800 mb-4">Quick Actions</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          onClick={() => setPage("study_hub")}
          className="flex items-center justify-center p-4 bg-green-500 text-white rounded-lg shadow hover:bg-green-600 transition text-lg font-semibold"
        >
          <span className="mr-2">📚</span> Continue Studying
        </button>
        <button
          onClick={() => alert("Quiz feature coming soon!")} // Placeholder for quiz
          className="flex items-center justify-center p-4 bg-orange-500 text-white rounded-lg shadow hover:bg-orange-600 transition text-lg font-semibold"
        >
          <span className="mr-2">📝</span> Take a Quiz
        </button>
      </div>

      {currentUserData?.completedSubTopics &&
        currentUserData.completedSubTopics.length > 0 && (
          <div className="mt-8 bg-white p-6 rounded-lg shadow-lg">
            <h2 className="text-2xl font-bold text-gray-800 mb-4">
              Recently Studied
            </h2>
            <ul className="list-disc pl-5 text-gray-700">
              {currentUserData.completedSubTopics
                .slice(-5)
                .reverse()
                .map((topicPath, index) => (
                  <li key={index} className="mb-1">
                    {topicPath.split("/").pop()}
                  </li>
                ))}
            </ul>
            {currentUserData.completedSubTopics.length > 5 && (
              <p className="text-sm text-gray-500 mt-2">...and more</p>
            )}
          </div>
        )}

      {!currentUserData?.completedSubTopics ||
        (currentUserData.completedSubTopics.length === 0 && (
          <div className="mt-8 p-6 text-center text-gray-600 border-2 border-dashed border-gray-300 rounded-lg">
            <p className="text-xl">
              Start exploring topics to earn points and track your progress!
            </p>
            <button
              onClick={() => setPage("study_hub")}
              className="mt-4 px-6 py-2 bg-indigo-600 text-white rounded-lg shadow hover:bg-indigo-700"
            >
              Go to Study Hub
            </button>
          </div>
        ))}
    </div>
  );
};

// --- Header and Sidebar Components ---
const Header = ({ onMenuClick }) => (
  <header className="bg-indigo-600 text-white p-4 flex items-center shadow-lg sticky top-0 z-10">
    <button
      onClick={onMenuClick}
      className="mr-4 p-2 rounded-full hover:bg-indigo-700"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        className="h-6 w-6"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M4 6h16M4 12h16m-7 6h7"
        />
      </svg>
    </button>
    <h1 className="text-2xl font-bold">Michael's Scholar App</h1>
  </header>
);

const Sidebar = ({ isOpen, onClose, setPage, currentUser, logout }) => {
  const handleNavigate = (page) => {
    setPage(page);
    onClose();
  };

  const handleLogout = async () => {
    await logout();
    setPage("login"); // Redirect to login page after logout
    onClose();
  };

  return (
    <>
      <div
        className={`fixed inset-0 bg-black bg-opacity-50 z-40 transition-opacity ${
          isOpen ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
        onClick={onClose}
      />
      <div
        className={`fixed top-0 left-0 h-full w-64 bg-white shadow-lg z-50 transform transition-transform ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="p-5 border-b">
          <h2 className="text-2xl font-bold text-indigo-700">Menu</h2>
          {currentUser && (
            <p className="text-sm text-gray-600 mt-2">
              Logged in as:{" "}
              <span className="font-semibold">{currentUser.email}</span>
            </p>
          )}
        </div>
        <nav className="p-2">
          {/* NEW: Dashboard Link */}
          {currentUser && (
            <button
              onClick={() => handleNavigate("dashboard")}
              className="w-full text-left p-3 rounded-lg hover:bg-gray-100 font-semibold"
            >
              📊 Dashboard
            </button>
          )}
          <button
            onClick={() => handleNavigate("study_hub")}
            className="w-full text-left p-3 rounded-lg hover:bg-gray-100 font-semibold"
          >
            📚 Study Hub
          </button>
          <button
            onClick={() => handleNavigate("calculator")}
            className="w-full text-left p-3 rounded-lg hover:bg-gray-100 font-semibold"
          >
            🧮 Calculator
          </button>
          <button
            onClick={() => handleNavigate("about")}
            className="w-full text-left p-3 rounded-lg hover:bg-gray-100 font-semibold"
          >
            ℹ️ About
          </button>

          {!currentUser ? (
            <button
              onClick={() => handleNavigate("login")}
              className="w-full text-left p-3 rounded-lg hover:bg-gray-100 font-semibold mt-2"
            >
              🔑 Login / Sign Up
            </button>
          ) : (
            <button
              onClick={handleLogout}
              className="w-full text-left p-3 rounded-lg hover:bg-red-100 text-red-600 font-semibold mt-2"
            >
              🚪 Logout
            </button>
          )}
        </nav>
      </div>
    </>
  );
};

// --- AppContent Component (formerly the main logic of App) ---
// This component consumes the AuthContext because it's rendered inside AuthProvider.
const AppContent = () => {
  const [currentPage, setCurrentPage] = useState("dashboard"); // MODIFIED: Default to dashboard
  const [isSidebarOpen, setSidebarOpen] = useState(false);

  // This useContext call is now safe because AppContent is rendered as a child of AuthProvider
  const { currentUser, logout, loadingAuth } = useContext(AuthContext);

  useEffect(() => {
    // If auth is not loading and there's no current user, default to login page
    if (!loadingAuth && !currentUser) {
      setCurrentPage("login");
    } else if (!loadingAuth && currentUser && currentPage === "login") {
      // If logged in and currently on login page, redirect to dashboard
      setCurrentPage("dashboard");
    }
  }, [loadingAuth, currentUser, currentPage]);

  if (loadingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-50 via-blue-50 to-purple-50">
        <AILoadingSpinner />
        <p className="ml-2 text-xl text-gray-700">Loading user session...</p>
      </div>
    );
  }

  const renderPage = () => {
    // If not logged in, force login page (unless it's the login page itself)
    if (!currentUser && currentPage !== "login") {
      return <AuthPage setPage={setCurrentPage} />;
    }

    switch (currentPage) {
      case "dashboard": // NEW PAGE CASE
        return <DashboardPage setPage={setCurrentPage} />;
      case "study_hub":
        return <StudyHubPage />;
      case "about":
        return <AboutPage />;
      case "calculator":
        return <CalculatorPage />;
      case "login":
        return <AuthPage setPage={setCurrentPage} />;
      default:
        // Default to dashboard if logged in, otherwise login
        return currentUser ? (
          <DashboardPage setPage={setCurrentPage} />
        ) : (
          <AuthPage setPage={setCurrentPage} />
        );
    }
  };

  return (
    <div className="min-h-screen from-indigo-50 via-blue-50 to-purple-50 bg-gradient-to-br">
      <Header onMenuClick={() => setSidebarOpen(true)} />
      <Sidebar
        isOpen={isSidebarOpen}
        onClose={() => setSidebarOpen(false)}
        setPage={setCurrentPage}
        currentUser={currentUser} // Pass currentUser from context
        logout={logout} // Pass logout function from context
      />
      <main>{renderPage()}</main>
    </div>
  );
};

// --- Main App Component ---
// This component's only job is to wrap the AuthProvider around AppContent.
export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
