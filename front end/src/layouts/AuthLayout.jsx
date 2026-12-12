import '../css/feedback.css';
import AuthPage from '../components/auth/AuthPage.jsx';

export default function AuthLayout({ mode, role, language }) {
    return <AuthPage mode={mode} sessionRole={role} language={language} />;
}
