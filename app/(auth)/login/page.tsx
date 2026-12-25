import AuthForm from '../../../components/AuthForm';
import Link from 'next/link';
export default function Page(){return (<div className="space-y-3"><AuthForm mode="login" /><p className="text-center text-sm">No account? <Link className="text-emerald-600 underline" href="/signup">Sign up</Link> · <Link className="text-emerald-600 underline" href="/reset-password">Forgot password?</Link></p></div>);}
