from flask import Flask, send_from_directory
from flask_cors import CORS
from config import Config
from app.storage import ensure_data_files

def create_app():
    app = Flask(__name__, template_folder="templates", static_folder="static")
    app.config.from_object(Config)

    CORS(app, resources={r"/api/*": {"origins": "*"}}, supports_credentials=True)
    ensure_data_files(app)

    # Security headers on every response
    @app.after_request
    def set_security_headers(response):
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        return response

    from app.blueprints import auth_bp, tasks_bp, habits_bp, chatbot_bp, reports_bp, timers_bp
    for bp in [auth_bp.bp, tasks_bp.bp, habits_bp.bp, chatbot_bp.bp, reports_bp.bp, timers_bp.bp]:
        app.register_blueprint(bp)

    # Serve SPA for all non-API routes
    @app.route("/", defaults={"path": ""})
    @app.route("/<path:path>")
    def serve(path):
        return send_from_directory(app.template_folder, "index.html")

    return app
