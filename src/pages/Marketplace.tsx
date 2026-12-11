import { Link } from "react-router-dom";
import { ArrowRight, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";

// Checklist #30: the parts store isn't built yet (no product data). This page used to show
// loading placeholders forever; now /marketplace and /marketplace/product/:id say so plainly.
const Marketplace = () => (
  <div className="min-h-[70vh] flex items-center justify-center px-4 py-16">
    <div className="max-w-md text-center">
      <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <ShoppingCart className="h-7 w-7" aria-hidden="true" />
      </div>
      <p className="text-sm font-semibold uppercase tracking-wide text-primary">Coming soon</p>
      <h1 className="mt-2 text-3xl font-bold text-foreground">Auto parts store</h1>
      <p className="mt-4 text-muted-foreground">
        Ordering OEM and aftermarket parts isn't open yet. If you need help on the road right
        now, book a roadside service.
      </p>
      <Button asChild className="mt-8">
        <Link to="/services">
          Get roadside help
          <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
        </Link>
      </Button>
    </div>
  </div>
);

export default Marketplace;
