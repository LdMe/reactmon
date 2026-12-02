import { useContext, useEffect } from "react";
import loggedInContext from "../context/loggedInContext";
import { LogOut } from "lucide-react";

const Logout = ({onFinish,auto=true}) => {
    const { logout } = useContext(loggedInContext);
    
    useEffect(() => {
        if(auto){
            handleLogout();
        }
    }, []);
    const handleLogout = async() => {
        const VITE_BACKEND_HOST = import.meta.env.VITE_BACKEND_HOST;
        await fetch(VITE_BACKEND_HOST+"/api/user/logout",{
            method:"POST",
            credentials:"include"
        });
        logout();
        onFinish("login");
        
    };
    return (
        <>
        {!auto && <button onClick={handleLogout}><LogOut size={18} aria-hidden="true" /> Cerrar sesión</button>}
        </>
    );
}

export default Logout