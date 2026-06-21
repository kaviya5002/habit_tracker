@echo off
echo === FlowAI Setup ===

REM Create virtual environment
python -m venv venv
call venv\Scripts\activate.bat

REM Install dependencies
pip install -r requirements.txt

REM Seed a demo user
python seed_demo.py

echo.
echo === Setup complete! ===
echo Run: venv\Scripts\activate ^&^& python run.py
echo Open: http://localhost:5000
echo Demo login: test@demo.com / password123
pause
