import React, { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "./ui/button";
import { ArrowRight, Menu, PhoneCall, ShieldCheck, X } from "lucide-react";
import UserMenu from "./UserMenu";
import { useTechnicianAuth } from "@/contexts/TechnicianAuthContext";
import { motion, AnimatePresence } from "framer-motion";

const Header = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const { isAuthenticated: isTechAuthenticated } = useTechnicianAuth();
  const isLiveMapPage = location.pathname === "/map";

  const partnerRoute = isTechAuthenticated ? "/technician/dashboard" : "/technician/register";
  const navItems = [
    { label: "Platform", to: "/", activePath: "/" },
    { label: "Why ResQNow", to: "/why-resqnow", activePath: "/why-resqnow" },
    { label: "Services", to: "/services", activePath: "/services" },
    { label: "Our Story", to: "/about", activePath: "/about" },
    { label: "Cities We Serve", to: "/cities", activePath: "/cities" },
  ];

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 20) {
        setIsScrolled(true);
      } else {
        setIsScrolled(false);
      }
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const toggleMobileMenu = () => setMobileMenuOpen(!mobileMenuOpen);

  const isActive = (path: string) => {
    if (path === "/") return location.pathname === "/" && !location.hash;
    if (path.startsWith("/#")) return location.hash === path.substring(1);
    return location.pathname === path || location.pathname.startsWith(`${path}/`);
  };

  return (
    <header className="sticky top-4 z-50 w-full px-4 md:px-8 transition-all duration-500 ease-in-out">
      <div
        className={`mx-auto flex h-[76px] max-w-7xl items-center justify-between px-6 lg:px-8 rounded-full border transition-all duration-500 ${
          isScrolled
            ? "border-white/60 bg-white/80 shadow-[0_8px_32px_rgba(0,0,0,0.06)] backdrop-blur-xl"
            : "border-white/40 bg-white/60 shadow-[0_4px_24px_rgba(0,0,0,0.03)] backdrop-blur-md"
        }`}
      >
        {/* Logo */}
        <Link to="/" className="flex items-center gap-2 group shrink-0" aria-label="ResQNow home">
          <img 
            src="/resqnow-logo.png" 
            alt="ResQNow Logo" 
            className="h-[64px] md:h-[80px] w-auto object-contain scale-110 md:scale-125 origin-left transition-transform duration-300 group-hover:scale-[1.15] md:group-hover:scale-[1.3]"
            onError={(e) => {
              e.currentTarget.src = 'https://placehold.co/150x40/transparent/3b82f6?text=ResQNow';
            }}
          />
        </Link>

        {/* Desktop Navigation: the full row from 1280px; below that the menu button (narrower
            screens used to scroll sideways). min-w-0 + overflow-hidden keep the page from ever
            growing wider than the screen, even with larger fonts. */}
        <nav className="hidden xl:flex min-w-0 items-center gap-5 2xl:gap-8 mx-4 py-2 overflow-hidden">
          {navItems.map((item) => {
            const active = isActive(item.activePath);
            return (
              <a
                key={item.label}
                href={item.to}
                className="relative text-[15px] font-bold text-slate-600 hover:text-slate-900 transition-colors flex items-center py-2 whitespace-nowrap"
              >
                {item.label}
                {active && (
                  <motion.div
                    layoutId="activeNavIndicator"
                    className="absolute -bottom-1 left-0 right-0 h-[3px] rounded-full bg-[#E53935] overflow-hidden shadow-[0_2px_8px_rgba(229,57,53,0.4)]"
                    transition={{ type: "spring", stiffness: 300, damping: 30 }}
                  >
                    {/* High-speed tracking blip running across the line */}
                    <motion.div
                      className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white to-transparent opacity-80"
                      initial={{ x: "-100%" }}
                      animate={{ x: "200%" }}
                      transition={{ 
                        duration: 1.5, 
                        repeat: Infinity, 
                        ease: "linear",
                        repeatDelay: 0.2
                      }}
                    />
                  </motion.div>
                )}
              </a>
            );
          })}
        </nav>

        {/* Desktop Actions */}
        <div className="flex items-center gap-3 xl:gap-4 shrink-0">
          <div className="hidden xl:flex items-center gap-3 2xl:gap-5">
            <Link 
              to={partnerRoute}
              className="text-[14px] font-bold text-slate-600 hover:text-slate-900 px-4 py-2 rounded-full border border-slate-300 hover:border-slate-400 bg-white/50 hover:bg-white/80 transition-all whitespace-nowrap shadow-sm"
            >
              Partner Network
            </Link>
            <Link 
              to="/contact"
              className="hidden 2xl:inline-block text-[14px] font-bold text-slate-500 hover:text-slate-900 transition-colors mr-2 whitespace-nowrap"
            >
              Contact
            </Link>
            
            {!isLiveMapPage && (
              <Button
                variant="outline"
                className="rounded-full border-slate-200 bg-white/50 backdrop-blur-sm font-bold text-slate-700 hover:bg-slate-50 hover:border-slate-300 transition-all shadow-sm"
                asChild
              >
                <Link to="/request-service/emergency">
                  <PhoneCall className="mr-2 h-4 w-4 text-red-500" />
                  SOS
                </Link>
              </Button>
            )}

            <div className="h-6 w-px bg-slate-200 mx-1"></div>

            <UserMenu />
          </div>

          <button
            className="xl:hidden text-slate-600 p-2 hover:bg-slate-100 rounded-xl transition-colors"
            onClick={toggleMobileMenu}
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X size={26} /> : <Menu size={26} />}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="xl:hidden absolute top-[90px] left-4 right-4 rounded-3xl bg-white/95 backdrop-blur-xl border border-white/50 shadow-[0_8px_32px_rgba(0,0,0,0.12)] overflow-hidden"
          >
            <div className="container py-6 px-4 flex flex-col gap-2">
              {navItems.map((item) => (
                <a
                  key={item.label}
                  href={item.to}
                  className={`font-bold py-4 px-4 text-base rounded-xl transition-colors ${
                    isActive(item.activePath)
                      ? "text-red-700 bg-red-50/80"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  {item.label}
                </a>
              ))}
              
              <Link
                  to={partnerRoute}
                  className={`font-bold py-4 px-4 text-base rounded-xl transition-colors ${
                    isActive("/technician")
                      ? "text-red-700 bg-red-50/80"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Partner With Us
              </Link>
              <Link
                  to="/contact"
                  className={`font-bold py-4 px-4 text-base rounded-xl transition-colors ${
                    isActive("/contact")
                      ? "text-red-700 bg-red-50/80"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Contact Sales
              </Link>

              <div className="py-4 px-4 border-t border-slate-100 mt-2">
                <UserMenu />
              </div>

              {!isLiveMapPage && (
                <Button
                  size="xl"
                  className="bg-red-600 hover:bg-red-700 text-white w-full mt-2 rounded-xl shadow-lg shadow-red-600/20 font-bold"
                  asChild
                >
                  <Link
                    to="/request-service/emergency"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <PhoneCall className="mr-3 h-5 w-5" />
                    Emergency SOS
                  </Link>
                </Button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};

export default Header;
