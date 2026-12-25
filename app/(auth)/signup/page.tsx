import AuthForm from '../../../components/AuthForm';
import Link from 'next/link';
export default function Page(){return (<div className="space-y-3"><AuthForm mode="signup" /><p className="text-center text-sm">Already have an account? <Link className="text-emerald-600 underline" href="/login">Log in</Link></p></div>);}
