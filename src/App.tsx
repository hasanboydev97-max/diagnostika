import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { useState, Suspense, lazy } from 'react';
import InitialLoader from './components/InitialLoader';
import { Toaster } from 'sonner';
import { MotionConfig } from 'framer-motion';
import ErrorBoundary from './components/ErrorBoundary';

// Code Splitting for routes
const Landing = lazy(() => import('./pages/Landing'));
const Login = lazy(() => import('./pages/Login'));
const Summary = lazy(() => import('./pages/Summary'));
const StudentDashboard = lazy(() => import('./pages/StudentDashboard'));
const Admin = lazy(() => import('./pages/Admin'));
const SuperAdmin = lazy(() => import('./pages/SuperAdmin'));
const OnlineTestsDashboard = lazy(() => import('./pages/OnlineTests/Dashboard'));
const CreateTest = lazy(() => import('./pages/OnlineTests/CreateTest'));
const TakeTest = lazy(() => import('./pages/OnlineTests/TakeTest'));
const TestResultView = lazy(() => import('./pages/OnlineTests/TestResultView'));
const TestDetails = lazy(() => import('./pages/OnlineTests/TestDetails'));
const TeacherAuth = lazy(() => import('./pages/OnlineTests/TeacherAuth'));
const LiveHost = lazy(() => import('./pages/OnlineTests/LiveHost'));
const LivePlayer = lazy(() => import('./pages/OnlineTests/LivePlayer'));
const DuelPlayer = lazy(() => import('./pages/OnlineTests/DuelPlayer'));
const GamesList = lazy(() => import('./pages/Games/GamesList'));
const MathNinja = lazy(() => import('./pages/Games/MathNinja'));
const EnglishWords = lazy(() => import('./pages/Games/EnglishWords'));
const RussianWords = lazy(() => import('./pages/Games/RussianWords'));
const FormulaChain = lazy(() => import('./pages/Games/FormulaChain'));
const MistakeInspector = lazy(() => import('./pages/Games/MistakeInspector'));
const MatchMaster = lazy(() => import('./pages/Games/MatchMaster'));
const WordBlast = lazy(() => import('./pages/Games/WordBlast'));
const GlobalTrivia = lazy(() => import('./pages/Games/GlobalTrivia'));
const ChessPuzzle = lazy(() => import('./pages/Games/ChessPuzzle'));
const FlagQuiz = lazy(() => import('./pages/Games/FlagQuiz'));
const SpellingBee = lazy(() => import('./pages/Games/SpellingBee'));
const Shashka = lazy(() => import('./pages/Games/Shashka'));
const GameContentEditor = lazy(() => import('./pages/Games/content/ContentEditor'));
const JoinGameClass = lazy(() => import('./pages/Games/classes/JoinGameClass'));
const TeacherGameClasses = lazy(() => import('./pages/Games/classes/TeacherGameClasses'));

// OMR Routes
const OMRGenerator = lazy(() => import('./pages/Admin/OMRGenerator'));
const OMRScanner = lazy(() => import('./pages/Admin/OMRScanner'));
const PracticeMistakes = lazy(() => import('./pages/OnlineTests/PracticeMistakes'));
const NotFound = lazy(() => import('./pages/NotFound'));
const Penalty = lazy(() => import('./pages/Games/Penalty'));
const GlobePin = lazy(() => import('./pages/Games/GlobePin'));
const PcBuild = lazy(() => import('./pages/Games/PcBuild'));
const TugOfWar = lazy(() => import('./pages/Games/TugOfWar'));
const Shop = lazy(() => import('./pages/Games/Shop'));
const Garden = lazy(() => import('./pages/Games/Garden'));

import PwaInstallPrompt from './components/PwaInstallPrompt';
import StageResultSheet from './components/games/journey/StageResultSheet';

const RouteLoader = () => (
  <div className="min-h-screen bg-[#fdfdfd] flex items-center justify-center">
    <div className="w-6 h-6 border-2 border-black/20 border-t-black rounded-full animate-spin"></div>
  </div>
);

function App() {
  const [appReady, setAppReady] = useState(false);

  return (
    // Tizimda «harakatni kamaytirish» yoqilgan bo'lsa, framer-motion ham animatsiyani o'chiradi
    <MotionConfig reducedMotion="user">
    <BrowserRouter>
      <PwaInstallPrompt />
      <StageResultSheet />
      <ErrorBoundary>
        <Suspense fallback={<RouteLoader />}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/summary/:resultId" element={<Summary />} />
            <Route path="/student-dashboard/:studentName" element={<StudentDashboard />} />
            <Route path="/admin" element={<Admin />} />
            <Route path="/superadmin" element={<SuperAdmin />} />
            <Route path="/admin/omr-generator" element={<OMRGenerator />} />
            <Route path="/admin/omr-scanner" element={<OMRScanner />} />
            
            {/* Teacher Auth */}
            <Route path="/teacher/login" element={<TeacherAuth />} />
            
            {/* Online Tests Routes */}
            <Route path="/online-tests" element={<OnlineTestsDashboard />} />
            <Route path="/online-tests/create" element={<CreateTest />} />
            <Route path="/online-tests/details/:testId" element={<TestDetails />} />
            <Route path="/online-tests/take/:testId" element={<TakeTest />} />
            <Route path="/online-tests/results/:resultId" element={<TestResultView />} />
            <Route path="/online-tests/practice" element={<PracticeMistakes />} />
            <Route path="/online-tests/live/host/:testId" element={<LiveHost />} />
            <Route path="/live" element={<LivePlayer />} />
            <Route path="/duel" element={<DuelPlayer />} />
            
            {/* Games Module */}
            <Route path="/games" element={<GamesList />} />
            <Route path="/games/content" element={<GameContentEditor />} />
            <Route path="/games/join" element={<JoinGameClass />} />
            <Route path="/games/classes" element={<TeacherGameClasses />} />
            <Route path="/games/math-ninja" element={<MathNinja />} />
            <Route path="/games/english-words" element={<EnglishWords />} />
            <Route path="/games/russian-words" element={<RussianWords />} />
            <Route path="/games/formula-chain" element={<FormulaChain />} />
            <Route path="/games/mistake-inspector" element={<MistakeInspector />} />
            <Route path="/games/match-master" element={<MatchMaster />} />
            <Route path="/games/word-blast" element={<WordBlast />} />
            <Route path="/games/global-trivia" element={<GlobalTrivia />} />
            <Route path="/games/chess-puzzle" element={<ChessPuzzle />} />
            <Route path="/games/flag-quiz" element={<FlagQuiz />} />
            <Route path="/games/spelling-bee" element={<SpellingBee />} />
            <Route path="/games/shashka" element={<Shashka />} />
            <Route path="/games/penalty" element={<Penalty />} />
            <Route path="/games/globe-pin" element={<GlobePin />} />
            <Route path="/games/pc-build" element={<PcBuild />} />
            <Route path="/games/arqon-tortish" element={<TugOfWar />} />
            <Route path="/games/dokoncha" element={<Shop />} />
            <Route path="/games/bogbon" element={<Garden />} />
            
            {/* Catch-all route to prevent blank screens */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </ErrorBoundary>
      <InitialLoader onComplete={() => setAppReady(true)} />
      {appReady && <Toaster position="top-right" richColors />}
    </BrowserRouter>
    </MotionConfig>
  );
}

export default App;
