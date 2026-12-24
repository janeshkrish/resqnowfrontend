import { Fragment } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { TERMS, TERMS_UPDATED } from "@/lib/legalText";

const TermsOfService = () => {
  return (
    <div className="container py-12 max-w-4xl">
      <div className="mb-8 text-center">
        <h1 className="text-3xl font-bold mb-2">Terms of Service</h1>
        <p className="text-muted-foreground">Last updated: {TERMS_UPDATED}</p>
      </div>

      <Card className="mb-8">
        <CardContent className="p-6 md:p-8 space-y-6">
          {TERMS.map((section, index) => (
            <Fragment key={section.title}>
              {index > 0 ? <Separator /> : null}
              <section>
                <h2 className="text-xl font-semibold mb-3 text-primary">{index + 1}. {section.title}</h2>
                {section.text ? <p className="text-muted-foreground leading-relaxed mb-2">{section.text}</p> : null}
                {section.points ? (
                  <ul className="list-disc pl-6 space-y-2 text-muted-foreground">
                    {section.points.map((point) => <li key={point.text}>{point.name ? <strong>{point.name}:</strong> : null} {point.text}</li>)}
                  </ul>
                ) : null}
                {index === TERMS.length - 1 ? (
                  <div className="bg-muted p-4 rounded-lg">
                    <p className="font-medium">ResQNow Legal</p>
                    <p>Email: <a href="mailto:resqnow01@gmail.com" className="text-red-600 hover:underline">resqnow01@gmail.com</a></p>
                    <p>Phone: <a href="tel:+919566510080" className="text-red-600 hover:underline">+91 9566510080</a></p>
                  </div>
                ) : null}
              </section>
            </Fragment>
          ))}
        </CardContent>
      </Card>

      <div className="text-center text-sm text-muted-foreground/80">
        &copy; {new Date().getFullYear()} ResQNow. All rights reserved.
      </div>
    </div>
  );
};

export default TermsOfService;
