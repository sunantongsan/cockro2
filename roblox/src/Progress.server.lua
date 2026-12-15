local Players=game:GetService("Players")
local RunService=game:GetService("RunService")
local shared=game:GetService("ReplicatedStorage"):WaitForChild("PotDuck")
local rules=require(shared:WaitForChild("Rules"))
local levels=require(shared:WaitForChild("Levels"))
local persistence=not RunService:IsStudio()
local db=persistence and game:GetService("DataStoreService"):GetDataStore("PotDuckFirstPond_v1")
local progress={}
Players.CharacterAutoLoads=false

local function load(player)
    if progress[player] then return end
    local record={best={},ready=false}
    progress[player]=record
    if db then
        local ok,data=pcall(function() return db:GetAsync(tostring(player.UserId)) end)
        if ok and type(data)=="table" then
            for i=1,#levels do record.best[tostring(i)]=math.clamp(tonumber(data[tostring(i)]) or 0,0,3) end
        end
    end
    if not player.Parent then return end
    for i=1,#levels do player:SetAttribute("PondStars"..i,record.best[tostring(i)] or 0) end
    record.ready=true
    player:SetAttribute("PondReady",true)
end
Players.PlayerAdded:Connect(load)
for _,p in ipairs(Players:GetPlayers()) do task.spawn(load,p) end
Players.PlayerRemoving:Connect(function(p) progress[p]=nil end)

shared:WaitForChild("Finish").OnServerEvent:Connect(function(player,index,history)
    local record=progress[player]
    if not record or not record.ready or type(index)~="number" or index%1~=0 or not levels[index] then return end
    if index>1 and (record.best[tostring(index-1)] or 0)==0 then return end
    local level=levels[index]
    if type(history)~="table" or #history<#level.ducks or #history>#level.ducks+level.wakeTaps+2 then return end
    local run=rules.begin(level)
    for _,id in ipairs(history) do
        if type(id)~="number" or not level.ducks[id] or rules.tap(run,id)=="ignore" then return end
    end
    if not run.finished then return end
    local key=tostring(index)
    local stars=rules.stars(run)
    if stars<=(record.best[key] or 0) then return end
    record.best[key]=stars
    player:SetAttribute("PondStars"..index,stars)
    if db then
        local ok=false
        for attempt=1,3 do
            ok=pcall(function()
                db:UpdateAsync(tostring(player.UserId),function(old)
                    old=type(old)=="table" and old or {}
                    old[key]=math.max(tonumber(old[key]) or 0,stars)
                    return old
                end)
            end)
            if ok then break end
            task.wait(attempt)
        end
        if not ok then warn("Pot Duck: progress could not be saved for this session") end
    end
end)
